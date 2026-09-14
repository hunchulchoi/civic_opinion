import { describe, it, expect, vi } from "vitest";
import type { Client } from "pg";
import { NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { withTestSchema } from "../helpers/dbSchema";
import { migrateUp } from "@/server/migrate";

const runIfDb = process.env.DATABASE_URL ? describe : describe.skip;

let dbClient: Client;

vi.mock("@/server/db", () => ({
  query: (text: string, params?: unknown[]) => dbClient.query(text, params),
  withTransaction: async (fn: (c: Client) => Promise<unknown>) => {
    await dbClient.query("BEGIN");
    try {
      const r = await fn(dbClient);
      await dbClient.query("COMMIT");
      return r;
    } catch (e) {
      await dbClient.query("ROLLBACK");
      throw e;
    }
  },
  getPool: () => ({ connect: async () => dbClient }),
  closePool: async () => {},
}));

import { GET as postsGet } from "@/app/api/posts/route";
import { GET as postDetailGet } from "@/app/api/posts/[postId]/route";

const P1 = "00000000-0000-4000-8000-000000000101";
const P2 = "00000000-0000-4000-8000-000000000102";
const P3 = "00000000-0000-4000-8000-000000000103";
const P4 = "00000000-0000-4000-8000-000000000104";
const P5 = "00000000-0000-4000-8000-000000000105";

function req(q: string) {
  return new NextRequest(`http://localhost:3000/api/posts?${q}`);
}

async function freshDb(fn: (client: Client) => Promise<void>) {
  await withTestSchema(async (client) => {
    dbClient = client;
    await migrateUp(client);
    for (const f of ["001-users.sql", "002-posts-votes.sql"]) {
      await client.query(
        await readFile(path.resolve(process.cwd(), "tests/fixtures", f), "utf8"),
      );
    }
    await fn(client);
  });
}

async function listJson(q: string) {
  const res = await postsGet(req(q));
  return { status: res.status, body: await res.json() };
}

runIfDb("GET /api/posts list·detail (integration)", () => {
  it("기본 최신순 목록: PUBLISHED만, 찬반·참여량 포함, P5 제외", async () => {
    await freshDb(async () => {
      const { status, body } = await listJson("");
      expect(status).toBe(200);
      const ids = body.items.map((i: { id: string }) => i.id);
      expect(ids).toEqual([P4, P3, P2, P1]);
      expect(ids).not.toContain(P5);
      const p1 = body.items.find((i: { id: string }) => i.id === P1);
      expect(p1).toMatchObject({ agreeCount: 2, disagreeCount: 1, totalCount: 3 });
      expect(body.countedAt).toBeTruthy();
    });
  });

  it("category·ageBand 필터와 show_age_band 연동", async () => {
    await freshDb(async () => {
      const election = await listJson("category=election");
      expect(election.body.items.map((i: { id: string }) => i.id)).toEqual([P2, P1]);

      const age20 = await listJson("ageBand=20대");
      expect(age20.body.items.map((i: { id: string }) => i.id).sort()).toEqual(
        [P1, P3].sort(),
      );

      const age30 = await listJson("ageBand=30대");
      expect(age30.body.items.map((i: { id: string }) => i.id)).toEqual([P2]);

      const none = await listJson("ageBand=NONE");
      expect(none.body.items.map((i: { id: string }) => i.id)).toEqual([P4]);

      const hidden = await listJson("category=local");
      expect(hidden.body.items).toEqual([]);
    });
  });

  it("sort=popular 참여량 내림차순, 잘못된 정렬·커서 400", async () => {
    await freshDb(async () => {
      const { body } = await listJson("sort=popular");
      const parts = body.items.map((i: { totalCount: number }) => i.totalCount);
      expect(parts).toEqual([3, 3, 2, 0]);

      expect((await listJson("sort=hacked")).status).toBe(400);
      expect((await listJson("cursor=%%%")).status).toBe(400);
      expect((await listJson("limit=999")).status).toBe(400);
    });
  });

  it("cursor 페이지네이션: limit=2 두 페이지로 전체 조회", async () => {
    await freshDb(async () => {
      const page1 = await listJson("limit=2");
      expect(page1.body.items).toHaveLength(2);
      expect(page1.body.items[0].id).toBe(P4);
      expect(page1.body.nextCursor).toBeTruthy();

      const page2 = await listJson(
        `limit=2&cursor=${encodeURIComponent(page1.body.nextCursor)}`,
      );
      expect(page2.body.items).toHaveLength(2);
      expect(page2.body.items[0].id).toBe(P2);
      expect(page2.body.nextCursor).toBeNull();
    });
  });

  it("상세: 집계·연령대·countedAt, HIDDEN·잘못된 ID는 404", async () => {
    await freshDb(async () => {
      const res = await postDetailGet(new Request("http://x"), {
        params: Promise.resolve({ postId: P1 }),
      });
      expect(res.status).toBe(200);
      const { post } = await res.json();
      expect(post).toMatchObject({
        id: P1,
        ageBand: "20대",
        agreeCount: 2,
        disagreeCount: 1,
        totalCount: 3,
      });
      expect(post.countedAt).toBeTruthy();

      const hidden = await postDetailGet(new Request("http://x"), {
        params: Promise.resolve({ postId: P5 }),
      });
      expect(hidden.status).toBe(404);

      const bad = await postDetailGet(new Request("http://x"), {
        params: Promise.resolve({ postId: "not-a-uuid" }),
      });
      expect(bad.status).toBe(404);
    });
  });
});
