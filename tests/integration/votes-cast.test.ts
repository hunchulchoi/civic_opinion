import { describe, it, expect, vi } from "vitest";
import type { Client } from "pg";
import { NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { withTestSchema, connectSchema } from "../helpers/dbSchema";
import { migrateUp } from "@/server/migrate";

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
import { castVote } from "@/features/votes/cast";
import { POST as votePost } from "@/app/api/posts/[postId]/votes/route";

const P1 = "00000000-0000-4000-8000-000000000101";
const P5 = "00000000-0000-4000-8000-000000000105";

function voteReq(token: string, postId: string, payload: unknown) {
  const req = new NextRequest(`http://localhost:3000/api/posts/${postId}/votes`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  req.cookies.set(SESSION_COOKIE, token);
  return req;
}

async function freshDb(fn: (client: Client, schema: string) => Promise<void>) {
  await withTestSchema(async (client, schema) => {
    dbClient = client;
    dbSchema = schema;
    await migrateUp(client);
    for (const f of ["001-users.sql", "002-posts-votes.sql"]) {
      await client.query(
        await readFile(path.resolve(process.cwd(), "tests/fixtures", f), "utf8"),
      );
    }
    await fn(client, schema);
  });
}

runIfDb("투표 트랜잭션·멱등 (integration)", () => {
  it("최초 투표 201 + CAST 이벤트 + 최신 집계 응답", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-v1" });
      const { token } = await createSession(client, userId);

      const res = await votePost(
        voteReq(token, P1, { choice: "AGREE", requestId: "req-aaa-0001" }),
        { params: Promise.resolve({ postId: P1 }) },
      );
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body).toMatchObject({
        accepted: true,
        currentChoice: "AGREE",
        agreeCount: 3,
        disagreeCount: 1,
        totalCount: 4,
      });
      expect(body.countedAt).toBeTruthy();

      const ev = await client.query(
        "SELECT action FROM vote_events WHERE request_id='req-aaa-0001'",
      );
      expect(ev.rows[0].action).toBe("CAST");
    });
  });

  it("같은 requestId 재전송 → 200 멱등, 새 이벤트 없음", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-v2" });
      const { token } = await createSession(client, userId);
      const ctx = { params: Promise.resolve({ postId: P1 }) };

      await votePost(voteReq(token, P1, { choice: "AGREE", requestId: "req-dup-1" }), ctx);
      const res = await votePost(
        voteReq(token, P1, { choice: "AGREE", requestId: "req-dup-1" }),
        ctx,
      );
      expect(res.status).toBe(200);
      const n = await client.query<{ c: string }>(
        "SELECT count(*)::text AS c FROM vote_events WHERE request_id='req-dup-1'",
      );
      expect(n.rows[0].c).toBe("1");
    });
  });

  it("같은 선택 다른 requestId → 200 멱등 성공", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-v3" });
      const { token } = await createSession(client, userId);
      const ctx = { params: Promise.resolve({ postId: P1 }) };

      await votePost(voteReq(token, P1, { choice: "AGREE", requestId: "req-x1-111" }), ctx);
      const res = await votePost(
        voteReq(token, P1, { choice: "AGREE", requestId: "req-x2-222" }),
        ctx,
      );
      expect(res.status).toBe(200);
      const v = await client.query<{ c: string }>(
        "SELECT count(*)::text AS c FROM votes WHERE post_id=$1 AND user_id=$2",
        [P1, userId],
      );
      expect(v.rows[0].c).toBe("1");
    });
  });

  it("다른 선택 재요청 → 409 VOTE_EXISTS + 기존 선택 유지", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-v4" });
      const { token } = await createSession(client, userId);
      const ctx = { params: Promise.resolve({ postId: P1 }) };

      await votePost(voteReq(token, P1, { choice: "AGREE", requestId: "req-c1-aaa" }), ctx);
      const res = await votePost(
        voteReq(token, P1, { choice: "DISAGREE", requestId: "req-c2-bbb" }),
        ctx,
      );
      expect(res.status).toBe(409);
      const body = await res.json();
      expect(body.error).toBe("VOTE_EXISTS");
      expect(body.currentChoice).toBe("AGREE");
    });
  });

  it("비로그인 401, 비활성 게시글 404, 잘못된 choice 400", async () => {
    await freshDb(async (client) => {
      const anon = await votePost(
        new NextRequest(`http://localhost:3000/api/posts/${P1}/votes`, {
          method: "POST",
          body: JSON.stringify({ choice: "AGREE" }),
        }),
        { params: Promise.resolve({ postId: P1 }) },
      );
      expect(anon.status).toBe(401);

      const { userId } = await provisionKakaoUser({ subject: "k-v5" });
      const { token } = await createSession(client, userId);

      const hidden = await votePost(
        voteReq(token, P5, { choice: "AGREE" }),
        { params: Promise.resolve({ postId: P5 }) },
      );
      expect(hidden.status).toBe(404);

      const bad = await votePost(
        voteReq(token, P1, { choice: "MAYBE" }),
        { params: Promise.resolve({ postId: P1 }) },
      );
      expect(bad.status).toBe(400);
    });
  });

  it("동시 10건 요청에서 유효 표는 1건 (D2)", async () => {
    await freshDb(async () => {
      const { userId } = await provisionKakaoUser({ subject: "k-v6" });
      const results = await Promise.allSettled(
        Array.from({ length: 10 }, (_, i) =>
          (async () => {
            const c = await connectSchema(dbSchema);
            try {
              return await castVote(c, {
                postId: P1,
                userId,
                choice: "AGREE",
                requestId: `req-conc-${i}`,
              });
            } finally {
              await c.end();
            }
          })(),
        ),
      );
      const kinds = results.map((r) =>
        r.status === "fulfilled" ? r.value.kind : "error",
      );
      expect(kinds.filter((k) => k === "created")).toHaveLength(1);
      expect(kinds.filter((k) => k === "error")).toHaveLength(0);

      const v = await dbClient.query<{ c: string }>(
        "SELECT count(*)::text AS c FROM votes WHERE post_id=$1 AND user_id=$2 AND status='ACTIVE'",
        [P1, userId],
      );
      expect(v.rows[0].c).toBe("1");
    });
  });
});
