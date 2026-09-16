import { describe, it, expect, vi, beforeEach } from "vitest";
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

// OpenSearch 클라이언트를 주입 가능한 fake로 교체한다.
const osState = {
  hits: [] as Array<{ _id: string; sort?: unknown[] }>,
  fail: null as Error | null,
  lastRequest: null as { index: string; body: Record<string, unknown> } | null,
};

vi.mock("@/server/opensearch", () => ({
  getSearchClient: () => ({
    async search(req: { index: string; body: Record<string, unknown> }) {
      osState.lastRequest = req;
      if (osState.fail) throw osState.fail;
      return { body: { hits: { hits: osState.hits } } };
    },
  }),
  searchConfig: () => ({
    node: "http://fake:9200",
    requestTimeoutMs: 1000,
    readAlias: "posts-read",
    writeAlias: "posts-write",
    versionedIndex: (v: number) => `posts-v${v}`,
  }),
}));

import { GET as postsGet } from "@/app/api/posts/route";

const P1 = "00000000-0000-4000-8000-000000000101";
const P2 = "00000000-0000-4000-8000-000000000102";
const P3 = "00000000-0000-4000-8000-000000000103";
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

beforeEach(() => {
  osState.hits = [];
  osState.fail = null;
  osState.lastRequest = null;
});

runIfDb("GET /api/posts?q= 검색 (integration, OS mock)", () => {
  it("검색어는 posts-read alias로 전달되고 hit 순서대로 hydration된다", async () => {
    await freshDb(async () => {
      osState.hits = [
        { _id: P2, sort: [5.1, 1757000000000, P2] },
        { _id: P1, sort: [4.9, 1756000000000, P1] },
      ];
      const { status, body } = await listJson("q=" + encodeURIComponent("선거"));
      expect(status).toBe(200);
      expect(osState.lastRequest?.index).toBe("posts-read");
      const reqBody = osState.lastRequest!.body as {
        query: { bool: { must: Array<{ multi_match: { query: string } }> } };
      };
      expect(reqBody.query.bool.must[0].multi_match.query).toBe("선거");
      expect(body.items.map((i: { id: string }) => i.id)).toEqual([P2, P1]);
      const p1 = body.items.find((i: { id: string }) => i.id === P1);
      expect(p1).toMatchObject({ agreeCount: 2, disagreeCount: 1, totalCount: 3 });
      expect(body.nextCursor).toBeNull();
    });
  });

  it("hit의 highlight fragment가 응답 item에 그대로 전달된다", async () => {
    await freshDb(async () => {
      osState.hits = [
        {
          _id: P1,
          sort: [5.1, 1757000000000, P1],
          highlight: {
            title: ["<mark>선거</mark> 관련 의견"],
            body: ["…<mark>선거</mark>일 유급휴일…"],
          },
        } as { _id: string; sort?: unknown[] },
        { _id: P2, sort: [4.9, 1756000000000, P2] },
      ];
      const { status, body } = await listJson("q=" + encodeURIComponent("선거"));
      expect(status).toBe(200);
      const p1 = body.items.find((i: { id: string }) => i.id === P1);
      expect(p1.highlight).toEqual({
        title: ["<mark>선거</mark> 관련 의견"],
        body: ["…<mark>선거</mark>일 유급휴일…"],
      });
      const p2 = body.items.find((i: { id: string }) => i.id === P2);
      expect(p2.highlight).toBeNull();
    });
  });

  it("stale hit(HIDDEN P5)·존재하지 않는 ID는 최종 응답에서 제거", async () => {
    await freshDb(async () => {
      osState.hits = [
        { _id: P5, sort: [9, 1, P5] },
        { _id: "00000000-0000-4000-8000-999999999999", sort: [8, 2, "x"] },
        { _id: P3, sort: [7, 3, P3] },
      ];
      const { status, body } = await listJson("q=의견");
      expect(status).toBe(200);
      expect(body.items.map((i: { id: string }) => i.id)).toEqual([P3]);
    });
  });

  it("category 필터와 search_after cursor가 OpenSearch 요청에 전달된다", async () => {
    await freshDb(async () => {
      osState.hits = [
        { _id: P3, sort: [7, 3, P3] },
        { _id: P1, sort: [6, 2, P1] },
        { _id: P2, sort: [5, 1, P2] },
      ];
      const page1 = await listJson("q=의견&category=welfare&limit=2");
      const reqBody = osState.lastRequest!.body as {
        query: { bool: { filter: unknown[] } };
        size: number;
      };
      expect(reqBody.size).toBe(3);
      expect(reqBody.query.bool.filter).toContainEqual({
        term: { category_slug: "welfare" },
      });
      expect(page1.body.nextCursor).toBeTruthy();

      osState.hits = [];
      const page2 = await listJson(
        `q=의견&category=welfare&limit=2&cursor=${encodeURIComponent(page1.body.nextCursor)}`,
      );
      expect(page2.status).toBe(200);
      expect(
        (osState.lastRequest!.body as { search_after?: unknown[] }).search_after,
      ).toEqual([6, 2, P1]);
    });
  });

  it("페이지 전량 hydration 탈락이어도 후속 페이지가 있으면 nextCursor 유지", async () => {
    await freshDb(async () => {
      osState.hits = [
        { _id: P5, sort: [9, 1, P5] },
        { _id: "00000000-0000-4000-8000-999999999999", sort: [8, 2, "x"] },
        { _id: P3, sort: [7, 3, P3] },
      ];
      const { status, body } = await listJson("q=의견&limit=2");
      expect(status).toBe(200);
      expect(body.items).toEqual([]);
      expect(body.nextCursor).toBeTruthy();
    });
  });

  it("cursor 위변조·형식 오류 → 400 INVALID_CURSOR", async () => {
    await freshDb(async () => {
      expect((await listJson("q=의견&cursor=%%%")).status).toBe(400);
      const res = await listJson("q=의견&cursor=%%%");
      expect(res.body.error).toBe("INVALID_CURSOR");
      // offset cursor 형식은 검색에서 거부
      const offset = Buffer.from(JSON.stringify({ o: 20 })).toString("base64url");
      const res2 = await listJson(`q=의견&cursor=${offset}`);
      expect(res2.status).toBe(400);
      // 다른 검색 컨텍스트의 정상 cursor도 재사용 불가
      osState.hits = [
        { _id: P3, sort: [7, 3, P3] },
        { _id: P1, sort: [6, 2, P1] },
        { _id: P2, sort: [5, 1, P2] },
      ];
      const p1 = await listJson("q=의견&limit=2");
      const res3 = await listJson(
        `q=다른검색&cursor=${encodeURIComponent(p1.body.nextCursor)}`,
      );
      expect(res3.status).toBe(400);
      expect(res3.body.error).toBe("INVALID_CURSOR");
    });
  });

  it("OpenSearch 장애 → 503 SEARCH_UNAVAILABLE, 일반 목록은 정상", async () => {
    await freshDb(async () => {
      osState.fail = new Error("connect timeout");
      const res = await listJson("q=선거");
      expect(res.status).toBe(503);
      expect(res.body.error).toBe("SEARCH_UNAVAILABLE");

      osState.fail = null;
      const normal = await listJson("");
      expect(normal.status).toBe(200);
      expect(normal.body.items).toHaveLength(4);
      expect(osState.lastRequest?.body).not.toBeNull();
    });
  });

  it("q 형식 오류 → 400 VALIDATION, q+sort=popular → 400", async () => {
    await freshDb(async () => {
      const res = await listJson("q=a");
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("VALIDATION");
      expect((await listJson("q=의견&sort=popular")).status).toBe(400);
    });
  });

  it("q 없으면 OpenSearch 호출 없이 기존 목록", async () => {
    await freshDb(async () => {
      const { status, body } = await listJson("sort=popular");
      expect(status).toBe(200);
      expect(body.items).toHaveLength(4);
      expect(osState.lastRequest).toBeNull();
    });
  });
});
