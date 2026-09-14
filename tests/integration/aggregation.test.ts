import { describe, it, expect, vi } from "vitest";
import type { Client } from "pg";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { withTestSchema } from "../helpers/dbSchema";
import { migrateUp } from "@/server/migrate";
import { categoryScoreboard, isValidAgeBand } from "@/features/aggregation/queries";

const runIfDb = process.env.DATABASE_URL ? describe : describe.skip;

let dbClient: Client;
vi.mock("@/server/db", () => ({
  query: (text: string, params?: unknown[]) => dbClient.query(text, params),
}));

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

runIfDb("카테고리 집계 공통 쿼리 (integration)", () => {
  it("전체 스코어보드: 시나리오 기대값과 순위", async () => {
    await freshDb(async (client) => {
      const sb = await categoryScoreboard(client);
      const by = Object.fromEntries(sb.categories.map((c) => [c.slug, c]));
      expect(by.welfare.totalCount).toBe(3);
      expect(by.election.totalCount).toBe(5);
      expect(by.realestate.totalCount).toBe(0);
      expect(by.local.totalCount).toBe(0);
      expect(by.election.agreeCount).toBe(3);
      expect(by.election.disagreeCount).toBe(2);
      expect(by.election.postCount).toBe(2);
      expect(by.election.rank).toBe(1);
      expect(by.welfare.rank).toBe(2);
      expect(by.local.rank).toBe(3);
      expect(by.realestate.rank).toBe(4);
      expect(sb.countedAt).toBeTruthy();
    });
  });

  it("ageBand=40대 필터: U3 표만 집계", async () => {
    await freshDb(async (client) => {
      const sb = await categoryScoreboard(client, { ageBand: "40대" });
      const by = Object.fromEntries(sb.categories.map((c) => [c.slug, c]));
      expect(by.election.agreeCount).toBe(1);
      expect(by.election.disagreeCount).toBe(1);
      expect(by.welfare.totalCount).toBe(1);
      expect(by.realestate.totalCount).toBe(0);
    });
  });

  it("REVOKED 표와 HIDDEN/DELETED 게시글 표는 제외", async () => {
    await freshDb(async (client) => {
      await client.query(
        `UPDATE votes SET status='REVOKED'
         WHERE post_id='00000000-0000-4000-8000-000000000103'
           AND user_id='00000000-0000-4000-8000-000000000003'`,
      );
      const sb = await categoryScoreboard(client);
      const by = Object.fromEntries(sb.categories.map((c) => [c.slug, c]));
      expect(by.welfare.totalCount).toBe(2);
      // P5 HIDDEN의 투표 1건은 local 집계에서 제외
      expect(by.local.totalCount).toBe(0);
    });
  });

  it("isValidAgeBand 화이트리스트", () => {
    expect(isValidAgeBand("40대")).toBe(true);
    expect(isValidAgeBand("80대 이상")).toBe(true);
    expect(isValidAgeBand("청소년")).toBe(false);
    expect(isValidAgeBand("")).toBe(false);
  });
});
