import { loadEnvFile } from "node:process";
import { getPool, closePool } from "../server/db";
import {
  getSearchClient,
  searchConfig,
  POSTS_INDEX_SETTINGS,
} from "../server/opensearch";

try {
  loadEnvFile(".env");
} catch {
  // 환경변수는 컨테이너에서 주입될 수 있다.
}

const BACKFILL_CHUNK = 500;
const NIL_UUID = "00000000-0000-0000-0000-000000000000";

async function setup(version: number) {
  const cfg = searchConfig();
  const client = getSearchClient();
  const index = cfg.versionedIndex(version);

  const exists = await client.indices.exists({ index });
  if (!exists.body) {
    await client.indices.create({ index, body: POSTS_INDEX_SETTINGS });
    console.log(`created index ${index}`);
  } else {
    console.log(`index ${index} already exists`);
  }

  // alias를 원자적으로 교체한다: 기존 대상 제거 + 새 인덱스 추가.
  const actions: Array<Record<string, unknown>> = [];
  const existing = await client.indices
    .getAlias({ name: `${cfg.readAlias},${cfg.writeAlias}` })
    .catch(() => null);
  if (existing?.body) {
    for (const [idx, entry] of Object.entries(
      existing.body as Record<string, { aliases?: Record<string, unknown> }>,
    )) {
      for (const alias of Object.keys(entry.aliases ?? {})) {
        if (idx !== index) actions.push({ remove: { index: idx, alias } });
      }
    }
  }
  actions.push({ add: { index, alias: cfg.readAlias } });
  actions.push({
    add: { index, alias: cfg.writeAlias, is_write_index: true },
  });
  await client.indices.updateAliases({ body: { actions } });
  console.log(`aliases: ${cfg.readAlias}, ${cfg.writeAlias} -> ${index}`);
}

async function backfill() {
  const cfg = searchConfig();
  const client = getSearchClient();
  const pool = getPool();

  let lastId = NIL_UUID;
  let total = 0;
  const failed: string[] = [];
  for (;;) {
    const res = await pool.query<{
      id: string;
      title: string;
      body: string;
      status: string;
      category_slug: string;
      created_at: Date;
      updated_at: Date;
    }>(
      `SELECT p.id, p.title, p.body, p.status,
              c.slug AS category_slug, p.created_at, p.updated_at
         FROM posts p
         JOIN categories c ON c.id = p.category_id
        WHERE p.status = 'PUBLISHED' AND p.id > $1
        ORDER BY p.id
        LIMIT $2`,
      [lastId, BACKFILL_CHUNK],
    );
    if (!res.rows.length) break;

    const bulk = await client.bulk({
      index: cfg.writeAlias,
      body: res.rows.flatMap((r) => [
        { index: { _id: r.id } },
        {
          post_id: r.id,
          title: r.title,
          body: r.body,
          category_slug: r.category_slug,
          status: r.status,
          created_at: r.created_at,
          updated_at: r.updated_at,
        },
      ]),
    });
    const items = (bulk.body?.items ?? []) as Array<Record<string, { status: number; error?: { reason?: string } }>>;
    let chunkFailed = 0;
    items.forEach((item, i) => {
      const op = item.index ?? item.create ?? { status: 500 };
      if (op.status >= 400) {
        chunkFailed += 1;
        failed.push(`${res.rows[i].id}: ${op.error?.reason ?? op.status}`);
      }
    });
    total += res.rows.length - chunkFailed;
    lastId = res.rows[res.rows.length - 1].id;
  }
  await client.indices.refresh({ index: cfg.writeAlias });
  if (failed.length) {
    console.error(`bulk item failures (${failed.length}):`);
    for (const f of failed.slice(0, 20)) console.error(`  ${f}`);
    throw new Error(`backfill incomplete: ${failed.length} item(s) failed`);
  }
  console.log(`backfilled ${total} posts -> ${cfg.writeAlias}`);
}

async function verify() {
  const cfg = searchConfig();
  const client = getSearchClient();
  const pool = getPool();
  const db = await pool.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM posts WHERE status='PUBLISHED'",
  );
  const os = await client.count({ index: cfg.readAlias });
  console.log(`postgres PUBLISHED=${db.rows[0].n} opensearch=${os.body.count}`);
  if (db.rows[0].n !== os.body.count) {
    throw new Error("count mismatch between postgres and opensearch");
  }
}

async function main() {
  const command = process.argv[2] ?? "all";
  const version = Number(process.argv[3] ?? 1);
  if (command === "setup") await setup(version);
  if (command === "backfill") await backfill();
  if (command === "verify") await verify();
  if (command === "all") {
    await setup(version);
    await backfill();
    await verify();
  }
  if (!["setup", "backfill", "verify", "all"].includes(command)) {
    throw new Error(`unknown command: ${command} (setup|backfill|verify|all) [version]`);
  }
}

main()
  .catch((err) => {
    console.error(err.message ?? err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
