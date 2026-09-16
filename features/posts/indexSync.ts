import type { Queryable } from "@/server/migrate";
import { logEvent } from "@/server/log";

export const OUTBOX_MAX_ATTEMPTS = 10;
const BACKOFF_CAP_SECONDS = 300;

interface OutboxEvent {
  id: string;
  entity_type: string;
  entity_id: string;
  action: "UPSERT" | "DELETE";
  attempts: number;
}

interface PostDocRow {
  id: string;
  title: string;
  body: string;
  status: string;
  category_slug: string;
  created_at: Date;
  updated_at: Date;
}

interface BulkItemResult {
  status: number;
  error?: { reason?: string };
}

export interface OutboxBulkClient {
  bulk(req: {
    index: string;
    body: unknown[];
    refresh?: boolean | "wait_for";
  }): Promise<{
    body: {
      errors?: boolean;
      items?: Array<Record<string, BulkItemResult>>;
    };
  }>;
}

function bulkItemStatus(item: Record<string, BulkItemResult>): BulkItemResult {
  return item.index ?? item.delete ?? item.create ?? item.update ?? { status: 500 };
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * 호출자가 트랜잭션을 보유해야 한다(FOR UPDATE SKIP LOCKED).
 * 같은 엔티티의 연속 이벤트는 최종 상태 하나로 압축한다.
 */
export async function processOutboxBatch(
  db: Queryable,
  os: OutboxBulkClient,
  index: string,
  batchSize = 100,
): Promise<{ claimed: number; succeeded: number; failed: number }> {
  const ev = await db.query<OutboxEvent>(
    `SELECT id, entity_type, entity_id, action, attempts
       FROM search_outbox
      WHERE processed_at IS NULL AND available_at <= now()
      ORDER BY id
      LIMIT $1
      FOR UPDATE SKIP LOCKED`,
    [batchSize],
  );
  if (!ev.rows.length) return { claimed: 0, succeeded: 0, failed: 0 };

  const byEntity = new Map<string, OutboxEvent[]>();
  for (const e of ev.rows) {
    const list = byEntity.get(e.entity_id) ?? [];
    list.push(e);
    byEntity.set(e.entity_id, list);
  }

  const upsertIds = [...byEntity.entries()]
    .filter(([, es]) => es[es.length - 1].action === "UPSERT")
    .map(([id]) => id);

  const docs = new Map<string, PostDocRow>();
  if (upsertIds.length) {
    const r = await db.query<PostDocRow>(
      `SELECT p.id, p.title, p.body, p.status,
              c.slug AS category_slug, p.created_at, p.updated_at
         FROM posts p
         JOIN categories c ON c.id = p.category_id
        WHERE p.id = ANY($1::uuid[])`,
      [upsertIds],
    );
    for (const row of r.rows) docs.set(row.id, row);
  }

  const ops: unknown[] = [];
  const opEntities: string[] = [];
  for (const [entityId, es] of byEntity) {
    const last = es[es.length - 1];
    const doc = docs.get(entityId);
    if (last.action === "DELETE" || !doc || doc.status !== "PUBLISHED") {
      ops.push({ delete: { _id: entityId } });
    } else {
      ops.push({ index: { _id: entityId } });
      ops.push({
        post_id: doc.id,
        title: doc.title,
        body: doc.body,
        category_slug: doc.category_slug,
        status: doc.status,
        created_at: doc.created_at,
        updated_at: doc.updated_at,
      });
    }
    opEntities.push(entityId);
  }

  let ok: boolean[];
  let itemErrors: (string | null)[];
  try {
    const res = await os.bulk({ index, body: ops, refresh: true });
    const items = res.body?.items ?? [];
    ok = opEntities.map((_, i) => {
      const item = items[i];
      if (!item) return false;
      const st = bulkItemStatus(item).status;
      // 존재하지 않는 문서 delete → 404는 멱등 성공으로 처리
      return st < 400 || st === 404;
    });
    itemErrors = opEntities.map((_, i) => {
      const item = items[i];
      if (!item) return "missing bulk item";
      const it = bulkItemStatus(item);
      return it.status < 400 || it.status === 404
        ? null
        : (it.error?.reason ?? `status ${it.status}`);
    });
  } catch (err) {
    const msg = errorText(err);
    ok = opEntities.map(() => false);
    itemErrors = opEntities.map(() => msg);
  }

  let succeeded = 0;
  let failed = 0;
  for (let i = 0; i < opEntities.length; i++) {
    const events = byEntity.get(opEntities[i])!;
    const ids = events.map((e) => e.id);
    if (ok[i]) {
      await db.query(
        "UPDATE search_outbox SET processed_at = now() WHERE id = ANY($1::bigint[])",
        [ids],
      );
      succeeded += ids.length;
    } else {
      const errMsg = itemErrors[i] ?? "unknown";
      const r = await db.query<{ attempts: number }>(
        `UPDATE search_outbox
            SET attempts = attempts + 1,
                last_error = $2,
                available_at = now() +
                  (LEAST(POWER(2, attempts + 1), ${BACKOFF_CAP_SECONDS})::text || ' seconds')::interval,
                processed_at = CASE WHEN attempts + 1 >= $3 THEN now() ELSE NULL END
          WHERE id = ANY($1::bigint[])
          RETURNING attempts`,
        [ids, errMsg, OUTBOX_MAX_ATTEMPTS],
      );
      failed += ids.length;
      if (r.rows.some((row) => row.attempts >= OUTBOX_MAX_ATTEMPTS)) {
        logEvent("error", "search_outbox_dead", {
          entityId: opEntities[i],
          attempts: OUTBOX_MAX_ATTEMPTS,
          lastError: errMsg,
        });
      } else {
        logEvent("warn", "search_outbox_retry", {
          entityId: opEntities[i],
          lastError: errMsg,
        });
      }
    }
  }
  return { claimed: ev.rows.length, succeeded, failed };
}
