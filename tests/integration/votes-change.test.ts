import { describe, it, expect, vi, afterEach } from "vitest";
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
import {
  POST as votePost,
  PATCH as votePatch,
  DELETE as voteDelete,
} from "@/app/api/posts/[postId]/votes/route";

const P1 = "00000000-0000-4000-8000-000000000101";

function req(token: string, method: string, payload?: unknown) {
  const r = new NextRequest(`http://localhost:3000/api/posts/${P1}/votes`, {
    method,
    body: payload === undefined ? undefined : JSON.stringify(payload),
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

afterEach(() => {
  delete process.env.VOTE_CHANGE_ALLOWED;
  delete process.env.VOTE_REVOKE_ALLOWED;
});

runIfDb("투표 변경·철회 (integration)", () => {
  it("PATCH: AGREE→DISAGREE 변경, CHANGE 이벤트와 집계 반영", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-ch1" });
      const { token } = await createSession(client, userId);

      await votePost(req(token, "POST", { choice: "AGREE", requestId: "chg-a-01" }), ctx);
      const res = await votePatch(
        req(token, "PATCH", { choice: "DISAGREE", requestId: "chg-a-02" }),
        ctx,
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.currentChoice).toBe("DISAGREE");
      expect(body.agreeCount).toBe(2);
      expect(body.disagreeCount).toBe(2);

      const ev = await client.query(
        "SELECT action, before_choice, after_choice FROM vote_events WHERE request_id='chg-a-02'",
      );
      expect(ev.rows[0]).toMatchObject({
        action: "CHANGE",
        before_choice: "AGREE",
        after_choice: "DISAGREE",
      });
    });
  });

  it("DELETE: REVOKED + 집계 제외, 재투표 시 RESTORE로 복귀", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-rv1" });
      const { token } = await createSession(client, userId);

      await votePost(req(token, "POST", { choice: "AGREE", requestId: "rvk-a-01" }), ctx);
      const del = await voteDelete(
        req(token, "DELETE", { requestId: "rvk-a-02" }),
        ctx,
      );
      expect(del.status).toBe(200);
      const body = await del.json();
      expect(body.agreeCount).toBe(2);
      expect(body.totalCount).toBe(3);
      expect(body.currentChoice).toBeNull();

      const again = await votePost(
        req(token, "POST", { choice: "DISAGREE", requestId: "rvk-a-03" }),
        ctx,
      );
      expect(again.status).toBe(201);
      const v = await client.query(
        "SELECT status, choice FROM votes WHERE post_id=$1 AND user_id=$2",
        [P1, userId],
      );
      expect(v.rows[0]).toMatchObject({ status: "ACTIVE", choice: "DISAGREE" });
      const actions = await client.query<{ action: string }>(
        `SELECT e.action FROM vote_events e
          JOIN votes v ON v.id = e.vote_id
         WHERE v.post_id=$1 AND v.user_id=$2 ORDER BY e.id`,
        [P1, userId],
      );
      expect(actions.rows.map((r) => r.action)).toEqual([
        "CAST",
        "REVOKE",
        "RESTORE",
      ]);
    });
  });

  it("변경 없는 PATCH는 200 same, 투표 없는 PATCH/DELETE는 404", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-ch2" });
      const { token } = await createSession(client, userId);

      const missing = await votePatch(
        req(token, "PATCH", { choice: "AGREE", requestId: "chg-b-01" }),
        ctx,
      );
      expect(missing.status).toBe(404);

      await votePost(req(token, "POST", { choice: "AGREE", requestId: "chg-b-02" }), ctx);
      const same = await votePatch(
        req(token, "PATCH", { choice: "AGREE", requestId: "chg-b-03" }),
        ctx,
      );
      expect(same.status).toBe(200);
      expect((await same.json()).currentChoice).toBe("AGREE");

      const twiceDel = await voteDelete(
        req(token, "DELETE", { requestId: "chg-b-04" }),
        ctx,
      );
      expect(twiceDel.status).toBe(200);
      const again = await voteDelete(
        req(token, "DELETE", { requestId: "chg-b-05" }),
        ctx,
      );
      expect(again.status).toBe(404);
    });
  });

  it("VOTE_CHANGE_ALLOWED=false 시 변경·철회 403", async () => {
    await freshDb(async (client) => {
      process.env.VOTE_CHANGE_ALLOWED = "false";
      process.env.VOTE_REVOKE_ALLOWED = "false";
      const { userId } = await provisionKakaoUser({ subject: "k-ch3" });
      const { token } = await createSession(client, userId);
      await votePost(req(token, "POST", { choice: "AGREE", requestId: "chg-c-01" }), ctx);

      const p = await votePatch(
        req(token, "PATCH", { choice: "DISAGREE", requestId: "chg-c-02" }),
        ctx,
      );
      expect(p.status).toBe(403);
      const d = await voteDelete(
        req(token, "DELETE", { requestId: "chg-c-03" }),
        ctx,
      );
      expect(d.status).toBe(403);
    });
  });
});
