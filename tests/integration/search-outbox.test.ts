import { describe, it, expect } from "vitest";
import type { Client } from "pg";
import { withTestSchema } from "../helpers/dbSchema";
import { migrateUp } from "@/server/migrate";
import { processOutboxBatch } from "@/features/posts/indexSync";

const runIfDb = process.env.DATABASE_URL ? describe : describe.skip;

interface BulkCall {
  index: string;
  body: Array<Record<string, unknown>>;
  refresh?: boolean;
}

function fakeOs(opts: { fail?: boolean; itemStatus?: Record<number, number> } = {}) {
  const calls: BulkCall[] = [];
  const client = {
    calls,
    async bulk(req: BulkCall) {
      calls.push(req);
      if (opts.fail) throw new Error("bulk rejected");
      const items: Array<Record<string, { status: number; error?: { reason: string } }>> = [];
      let opIdx = 0;
      for (const line of req.body) {
        const opName = ["index", "delete", "create", "update"].find(
          (k) => k in line,
        );
        if (!opName) continue;
        const status = opts.itemStatus?.[opIdx] ?? 200;
        items.push({
          [opName]:
            status >= 400
              ? { status, error: { reason: "boom" } }
              : { status },
        });
        opIdx += 1;
      }
      return {
        body: {
          errors: items.some((i) => Object.values(i)[0].status >= 400),
          items,
        },
      };
    },
  };
  return client;
}

async function freshDb(fn: (client: Client) => Promise<void>) {
  await withTestSchema(async (client) => {
    await migrateUp(client);
    await client.query(
      `INSERT INTO users(id, status) VALUES
        ('00000000-0000-4000-8000-000000000001','ACTIVE')`,
    );
    await fn(client);
  });
}

const NEW_POST = `INSERT INTO posts(id, author_user_id, category_id, title, body, status)
  VALUES ('00000000-0000-4000-8000-000000000101',
          '00000000-0000-4000-8000-000000000001',
          (SELECT id FROM categories WHERE slug='election'), $1, $2, $3)`;

runIfDb("search_outbox 트리거 + 워커 (integration)", () => {
  it("PUBLISHED INSERT → UPSERT 이벤트, 비공개 INSERT → 이벤트 없음", async () => {
    await freshDb(async (client) => {
      await client.query(NEW_POST, ["청년주택 공급 확대", "본문 내용입니다", "PUBLISHED"]);
      await client.query(NEW_POST.replace("0101", "0102"), [
        "숨김 글",
        "본문 내용입니다",
        "HIDDEN",
      ]);
      const rows = await client.query(
        "SELECT entity_id, action FROM search_outbox ORDER BY id",
      );
      expect(rows.rows).toEqual([
        {
          entity_id: "00000000-0000-4000-8000-000000000101",
          action: "UPSERT",
        },
      ]);
    });
  });

  it("UPDATE: 내용 수정→UPSERT, PUBLISHED→HIDDEN→DELETE, 복귀→UPSERT", async () => {
    await freshDb(async (client) => {
      await client.query(NEW_POST, ["제목", "본문 내용입니다", "PUBLISHED"]);
      await client.query(
        "UPDATE posts SET title='수정 제목' WHERE id='00000000-0000-4000-8000-000000000101'",
      );
      await client.query(
        "UPDATE posts SET status='HIDDEN' WHERE id='00000000-0000-4000-8000-000000000101'",
      );
      await client.query(
        "UPDATE posts SET status='PUBLISHED' WHERE id='00000000-0000-4000-8000-000000000101'",
      );
      const rows = await client.query(
        "SELECT action FROM search_outbox ORDER BY id",
      );
      expect(rows.rows.map((r) => r.action)).toEqual([
        "UPSERT",
        "UPSERT",
        "DELETE",
        "UPSERT",
      ]);
    });
  });

  it("워커: UPSERT 이벤트 → bulk index, 처리 후 processed_at 기록", async () => {
    await freshDb(async (client) => {
      await client.query(NEW_POST, ["청년주택 확대", "주거 본문입니다", "PUBLISHED"]);
      const os = fakeOs();
      await client.query("BEGIN");
      const done = await processOutboxBatch(client, os as never, "posts-write", 10);
      await client.query("COMMIT");
      expect(done.succeeded).toBe(1);
      expect(os.calls).toHaveLength(1);
      expect(os.calls[0].index).toBe("posts-write");
      const [meta, doc] = os.calls[0].body as [
        { index: { _id: string } },
        Record<string, unknown>,
      ];
      expect(meta.index._id).toBe("00000000-0000-4000-8000-000000000101");
      expect(doc).toMatchObject({
        post_id: "00000000-0000-4000-8000-000000000101",
        title: "청년주택 확대",
        category_slug: "election",
        status: "PUBLISHED",
      });
      const row = await client.query(
        "SELECT processed_at FROM search_outbox LIMIT 1",
      );
      expect(row.rows[0].processed_at).not.toBeNull();
    });
  });

  it("워커: bulk 호출 실패 → attempts 증가·재시도 예약·미처리 유지", async () => {
    await freshDb(async (client) => {
      await client.query(NEW_POST, ["제목", "본문 내용입니다", "PUBLISHED"]);
      const os = fakeOs({ fail: true });
      await client.query("BEGIN");
      const done = await processOutboxBatch(client, os as never, "posts-write", 10);
      await client.query("COMMIT");
      expect(done.failed).toBe(1);
      const row = await client.query(
        "SELECT attempts, processed_at, last_error, available_at FROM search_outbox LIMIT 1",
      );
      expect(row.rows[0]).toMatchObject({ attempts: 1, processed_at: null });
      expect(row.rows[0].last_error).toContain("bulk rejected");
      expect(new Date(row.rows[0].available_at).getTime()).toBeGreaterThan(
        Date.now(),
      );
    });
  });

  it("워커: 개별 item 실패만 재시도, HIDDEN된 글은 delete op로 전환", async () => {
    await freshDb(async (client) => {
      await client.query(NEW_POST, ["제목", "본문 내용입니다", "PUBLISHED"]);
      await client.query(NEW_POST.replace("0101", "0102"), [
        "두번째",
        "본문 내용입니다",
        "PUBLISHED",
      ]);
      // 두번째 글을 곧바로 숨김 → UPSERT 이벤트가 있어도 delete로 반영돼야 함
      await client.query(
        "UPDATE posts SET status='HIDDEN' WHERE id='00000000-0000-4000-8000-000000000102'",
      );
      const os = fakeOs({ itemStatus: { 0: 500 } });
      await client.query("BEGIN");
      const done = await processOutboxBatch(client, os as never, "posts-write", 10);
      await client.query("COMMIT");
      // 이벤트 3건: P1 UPSERT, P2 UPSERT, P2 DELETE → 배치 후 최신 상태로 압축
      expect(os.calls).toHaveLength(1);
      const ops = os.calls[0].body;
      // P2는 최종적으로 delete만 남아야 한다
      const deleteOps = ops.filter((o) => (o as { delete?: unknown }).delete);
      expect(deleteOps).toEqual([
        { delete: { _id: "00000000-0000-4000-8000-000000000102" } },
      ]);
      expect(done.failed).toBeGreaterThanOrEqual(1);
      expect(done.succeeded).toBeGreaterThanOrEqual(1);
      const pending = await client.query(
        "SELECT attempts, processed_at FROM search_outbox ORDER BY id",
      );
      expect(pending.rows.some((r) => r.processed_at === null)).toBe(true);
    });
  });

  it("워커: 지연된 DELETE 이벤트도 현재 PUBLISHED면 index로 반영(순서 역전 방지)", async () => {
    await freshDb(async (client) => {
      await client.query(NEW_POST, ["재게시된 글", "본문 내용입니다", "PUBLISHED"]);
      // 과거 DELETE 이벤트만 남은 상태를 시뮬레이션
      await client.query("DELETE FROM search_outbox");
      await client.query(
        `INSERT INTO search_outbox(entity_type, entity_id, action)
         VALUES ('post', '00000000-0000-4000-8000-000000000101', 'DELETE')`,
      );
      const os = fakeOs();
      await client.query("BEGIN");
      await processOutboxBatch(client, os as never, "posts-write", 10);
      await client.query("COMMIT");
      const ops = os.calls[0].body;
      expect(ops[0]).toEqual({
        index: { _id: "00000000-0000-4000-8000-000000000101" },
      });
      expect(ops[1]).toMatchObject({ title: "재게시된 글" });
    });
  });

  it("워커: 없는 문서 delete 404는 멱등 성공", async () => {
    await freshDb(async (client) => {
      await client.query(NEW_POST, ["제목", "본문 내용입니다", "PUBLISHED"]);
      await client.query(
        "UPDATE posts SET status='HIDDEN' WHERE id='00000000-0000-4000-8000-000000000101'",
      );
      const os = fakeOs({ itemStatus: { 0: 404 } });
      await client.query("BEGIN");
      const done = await processOutboxBatch(client, os as never, "posts-write", 10);
      await client.query("COMMIT");
      expect(done.failed).toBe(0);
      expect(done.succeeded).toBeGreaterThanOrEqual(1);
    });
  });

  it("워커: 최대 재시도 초과 시 dead-letter로 큐에서 제거", async () => {
    await freshDb(async (client) => {
      await client.query(NEW_POST, ["제목", "본문 내용입니다", "PUBLISHED"]);
      await client.query(
        "UPDATE search_outbox SET attempts = 9 WHERE entity_id='00000000-0000-4000-8000-000000000101'",
      );
      const os = fakeOs({ fail: true });
      await client.query("BEGIN");
      const done = await processOutboxBatch(client, os as never, "posts-write", 10);
      await client.query("COMMIT");
      expect(done.failed).toBe(1);
      const row = await client.query(
        "SELECT attempts, processed_at FROM search_outbox LIMIT 1",
      );
      expect(row.rows[0].attempts).toBe(10);
      expect(row.rows[0].processed_at).not.toBeNull();
    });
  });
});
