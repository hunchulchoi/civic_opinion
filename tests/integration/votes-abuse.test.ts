import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import type { Client } from "pg";
import { NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { withTestSchema, connectSchema } from "../helpers/dbSchema";
import { migrateUp } from "@/server/migrate";
import { resetRateLimits } from "@/server/rateLimit";

const runIfDb = process.env.DATABASE_URL ? describe : describe.skip;

let dbClient: Client;
let dbSchema = "";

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
  getPool: () => ({
    connect: async () => {
      const c = await connectSchema(dbSchema);
      return Object.assign(c, { release: () => c.end() });
    },
  }),
  closePool: async () => {},
}));

import { provisionKakaoUser } from "@/features/auth/provision";
import { createSession, SESSION_COOKIE } from "@/features/auth/session";
import { POST as votePost } from "@/app/api/posts/[postId]/votes/route";

const P1 = "00000000-0000-4000-8000-000000000101";

function req(token: string, payload: unknown) {
  const r = new NextRequest(`http://localhost:3000/api/posts/${P1}/votes`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  r.cookies.set(SESSION_COOKIE, token);
  return r;
}
const ctx = { params: Promise.resolve({ postId: P1 }) };

async function freshDb(fn: (client: Client) => Promise<void>) {
  await withTestSchema(async (client, schema) => {
    dbClient = client;
    dbSchema = schema;
    await migrateUp(client);
    for (const f of ["001-users.sql", "002-posts-votes.sql"]) {
      await client.query(
        await readFile(path.resolve(process.cwd(), "tests/fixtures", f), "utf8"),
      );
    }
    await fn(client);
  });
}

beforeEach(() => resetRateLimits());
afterEach(() => {
  delete process.env.VOTE_RATE_LIMIT;
  vi.restoreAllMocks();
});

runIfDb("속도 제한·어뷰징 로그 (integration)", () => {
  it("한도 초과 시 429 + rate_limited 구조화 로그", async () => {
    await freshDb(async (client) => {
      process.env.VOTE_RATE_LIMIT = "3";
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const { userId } = await provisionKakaoUser({ subject: "k-rl1" });
      const { token } = await createSession(client, userId);

      const statuses: number[] = [];
      for (let i = 0; i < 5; i++) {
        const res = await votePost(
          req(token, { choice: "AGREE", requestId: `rl-req-0${i}` }),
          ctx,
        );
        statuses.push(res.status);
      }
      expect(statuses).toEqual([201, 200, 200, 429, 429]);
      const limited = warn.mock.calls
        .map((c) => JSON.parse(c[0] as string))
        .filter((e) => e.event === "rate_limited");
      expect(limited.length).toBe(2);
      expect(limited[0].userId).toBe(userId);
    });
  });

  it("409 충돌 반복 시 vote_conflict 경고 로그", async () => {
    await freshDb(async (client) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const { userId } = await provisionKakaoUser({ subject: "k-cf1" });
      const { token } = await createSession(client, userId);

      await votePost(req(token, { choice: "AGREE", requestId: "cf-req-1" }), ctx);
      for (let i = 0; i < 3; i++) {
        const res = await votePost(
          req(token, { choice: "DISAGREE", requestId: `cf-conf-${i}` }),
          ctx,
        );
        expect(res.status).toBe(409);
      }
      const conflicts = warn.mock.calls
        .map((c) => JSON.parse(c[0] as string))
        .filter((e) => e.event === "vote_conflict");
      expect(conflicts.length).toBe(3);
      expect(conflicts[0]).toMatchObject({
        attemptedChoice: "DISAGREE",
        existingChoice: "AGREE",
      });
    });
  });
});
