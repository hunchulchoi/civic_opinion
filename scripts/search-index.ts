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

const INDEX_VERSION = 1;
const BACKFILL_CHUNK = 500;

async function setup() {
  const cfg = searchConfig();
  const client = getSearchClient();
  const index = cfg.versionedIndex(INDEX_VERSION);

  const exists = await client.indices.exists({ index });
  if (!exists.body) {
    await client.indices.create({ index, body: POSTS_INDEX_SETTINGS });
    console.log(`created index ${index}`);
  } else {
    console.log(`index ${index} already exists`);
  }

  await client.indices.updateAliases({
    body: {
      actions: [
        {
          add: { index, alias: cfg.readAlias },
        },
        {
          add: { index, alias: cfg.writeAlias, is_write_index: true },
        },
      ],
    },
  });
  console.log(`aliases: ${cfg.readAlias}, ${cfg.writeAlias} -> ${index}`);
}

async function backfill() {
  const cfg = searchConfig();
  const client = getSearchClient();
  const pool = getPool();

  let lastId = "";
  let total = 0;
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
      [lastId || "00000000-0000-0000-0000-000000000000", BACKFILL_CHUNK],
    );
    if (!res.rows.length) break;

    await client.bulk({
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
      refresh: false,
    });
    total += res.rows.length;
    lastId = res.rows[res.rows.length - 1].id;
  }
  await client.indices.refresh({ index: cfg.writeAlias });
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
}

async function main() {
  const command = process.argv[2] ?? "all";
  if (command === "setup" || command === "all") await setup();
  if (command === "backfill" || command === "all") await backfill();
  if (command === "verify" || command === "all") await verify();
  if (!["setup", "backfill", "verify", "all"].includes(command)) {
    throw new Error(`unknown command: ${command} (setup|backfill|verify|all)`);
  }
}

main()
  .catch((err) => {
    console.error(err.message ?? err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
