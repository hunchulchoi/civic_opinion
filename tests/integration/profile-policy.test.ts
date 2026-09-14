import { describe, it, expect, vi } from "vitest";
import type { Client } from "pg";
import { NextRequest } from "next/server";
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

import { provisionKakaoUser } from "@/features/auth/provision";
import { createSession, getUserBySessionToken, SESSION_COOKIE } from "@/features/auth/session";
import { PATCH as mePatch, GET as meGet } from "@/app/api/me/route";
import { POST as withdrawPost } from "@/app/api/me/withdraw/route";

function authedReq(
  url: string,
  token: string,
  init?: { method?: string; body?: string },
) {
  const req = new NextRequest(url, init);
  req.cookies.set(SESSION_COOKIE, token);
  return req;
}

async function freshDb(fn: (client: Client) => Promise<void>) {
  await withTestSchema(async (client) => {
    dbClient = client;
    await migrateUp(client);
    await fn(client);
  });
}

runIfDb("profile·탈퇴 정책 (integration)", () => {
  it("PATCH /api/me: 연령대 자기신고 설정·해제, 잘못된 값 400", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-age" });
      const { token } = await createSession(client, userId);

      const okRes = await mePatch(
        authedReq("http://localhost:3000/api/me", token, {
          method: "PATCH",
          body: JSON.stringify({ ageBand: "40대" }),
        }),
      );
      expect(okRes.status).toBe(200);
      const p = await client.query(
        "SELECT age_band, age_source FROM profiles WHERE user_id=$1",
        [userId],
      );
      expect(p.rows[0]).toMatchObject({ age_band: "40대", age_source: "SELF_DECLARED" });

      const badRes = await mePatch(
        authedReq("http://localhost:3000/api/me", token, {
          method: "PATCH",
          body: JSON.stringify({ ageBand: "15세" }),
        }),
      );
      expect(badRes.status).toBe(400);

      const clearRes = await mePatch(
        authedReq("http://localhost:3000/api/me", token, {
          method: "PATCH",
          body: JSON.stringify({ ageBand: null }),
        }),
      );
      expect(clearRes.status).toBe(200);
      const p2 = await client.query(
        "SELECT age_band, age_source FROM profiles WHERE user_id=$1",
        [userId],
      );
      expect(p2.rows[0]).toMatchObject({ age_band: null, age_source: "NONE" });
    });
  });

  it("PATCH /api/me: 비로그인 401", async () => {
    const res = await mePatch(
      new NextRequest("http://localhost:3000/api/me", {
        method: "PATCH",
        body: JSON.stringify({ ageBand: "20대" }),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("탈퇴: 세션 전량 폐기·프로필 익명화, 재로그인 시 같은 회원으로 복귀해 우회 불가", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({
        subject: "k-wd",
        ageRange: "20~29",
      });
      const s1 = await createSession(client, userId);
      const s2 = await createSession(client, userId);

      const res = await withdrawPost(
        authedReq("http://localhost:3000/api/me/withdraw", s1.token, { method: "POST" }),
      );
      expect(res.status).toBe(200);

      expect(await getUserBySessionToken(s1.token)).toBeNull();
      expect(await getUserBySessionToken(s2.token)).toBeNull();

      const u = await client.query(
        "SELECT status, withdrawn_at FROM users WHERE id=$1",
        [userId],
      );
      expect(u.rows[0].status).toBe("WITHDRAWN");
      const p = await client.query(
        "SELECT display_name, age_band, age_source FROM profiles WHERE user_id=$1",
        [userId],
      );
      expect(p.rows[0]).toMatchObject({
        display_name: null,
        age_band: null,
        age_source: "NONE",
      });
      const ev = await client.query(
        "SELECT event_type FROM auth_events WHERE actor_user_id=$1",
        [userId],
      );
      expect(ev.rows.map((r) => r.event_type)).toContain("WITHDRAW");

      const back = await provisionKakaoUser({ subject: "k-wd" });
      expect(back.userId).toBe(userId);
      const st = await client.query("SELECT status FROM users WHERE id=$1", [userId]);
      expect(st.rows[0].status).toBe("ACTIVE");
    });
  });

  it("GET /api/me는 내부 ID·카카오 식별자를 노출하지 않는다", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-me", nickname: "닉" });
      const { token } = await createSession(client, userId);
      const res = await meGet(authedReq("http://localhost:3000/api/me", token));
      expect(res.status).toBe(200);
      const body = await res.json();
      const serialized = JSON.stringify(body);
      expect(serialized).not.toContain(userId);
      expect(serialized).not.toContain("k-me");
    });
  });

  it("verified_identities 확장 테이블이 존재한다", async () => {
    await freshDb(async (client) => {
      const t = await client.query<{ n: string }>(
        `SELECT count(*)::text AS n FROM information_schema.tables
         WHERE table_schema = current_schema() AND table_name = 'verified_identities'`,
      );
      expect(t.rows[0].n).toBe("1");
    });
  });
});
