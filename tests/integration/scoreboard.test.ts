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
}));

import { GET as scoreboardGet } from "@/app/api/scoreboard/route";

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

function req(qs = "") {
  return new NextRequest(`http://localhost:3000/api/scoreboard${qs}`);
}

runIfDb("GET /api/scoreboard (integration)", () => {
  it("비로그인 공개 조회: 카테고리·순위·countedAt 응답", async () => {
    await freshDb(async () => {
      const res = await scoreboardGet(req());
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.countedAt).toBeTruthy();
      const by = Object.fromEntries(
        body.categories.map((c: { slug: string }) => [c.slug, c]),
      );
      expect(by.election.totalCount).toBe(5);
      expect(by.election.rank).toBe(1);
      expect(by.welfare.rank).toBe(2);
    });
  });

  it("ageBand 필터 적용 + 잘못된 값 400", async () => {
    await freshDb(async () => {
      const ok = await scoreboardGet(req("?ageBand=40%EB%8C%80"));
      expect(ok.status).toBe(200);
      const body = await ok.json();
      expect(body.filters.ageBand).toBe("40대");
      const by = Object.fromEntries(
        body.categories.map((c: { slug: string }) => [c.slug, c]),
      );
      expect(by.election.totalCount).toBe(2);

      const bad = await scoreboardGet(req("?ageBand=hacker"));
      expect(bad.status).toBe(400);
    });
  });
});
