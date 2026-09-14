import { describe, it, expect, vi } from "vitest";
import type { Client } from "pg";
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

import { provisionKakaoUser, LoginRejectedError } from "@/features/auth/provision";
import {
  createSession,
  getUserBySessionToken,
  revokeSession,
} from "@/features/auth/session";

async function freshDb(fn: (client: Client) => Promise<void>) {
  await withTestSchema(async (client) => {
    dbClient = client;
    await migrateUp(client);
    await fn(client);
  });
}

runIfDb("auth lifecycle (integration)", () => {
  it("신규 카카오 subject → user+identity+profile 생성, 재로그인은 같은 회원", async () => {
    await freshDb(async (client) => {
      const first = await provisionKakaoUser({
        subject: "k-100",
        nickname: "길동",
        ageRange: "30~39",
      });
      expect(first.created).toBe(true);

      const again = await provisionKakaoUser({ subject: "k-100" });
      expect(again.created).toBe(false);
      expect(again.userId).toBe(first.userId);

      const profile = await client.query(
        "SELECT age_band, age_source FROM profiles WHERE user_id=$1",
        [first.userId],
      );
      expect(profile.rows[0]).toMatchObject({
        age_band: "30대",
        age_source: "KAKAO",
      });
    });
  });

  it("정지 회원 로그인 거부, 탈퇴 회원은 같은 회원으로 복귀한다", async () => {
    await freshDb(async (client) => {
      const p = await provisionKakaoUser({ subject: "k-200" });
      await client.query("UPDATE users SET status='SUSPENDED' WHERE id=$1", [
        p.userId,
      ]);
      await expect(
        provisionKakaoUser({ subject: "k-200" }),
      ).rejects.toBeInstanceOf(LoginRejectedError);

      const w = await provisionKakaoUser({ subject: "k-300" });
      await client.query(
        "UPDATE users SET status='WITHDRAWN', withdrawn_at=now() WHERE id=$1",
        [w.userId],
      );
      const back = await provisionKakaoUser({ subject: "k-300" });
      expect(back.userId).toBe(w.userId);
      const st = await client.query(
        "SELECT status FROM users WHERE id=$1",
        [w.userId],
      );
      expect(st.rows[0].status).toBe("ACTIVE");
    });
  });

  it("세션 생성→조회→만료/폐기/정지 회원 차단", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-400" });

      const session = await createSession(client, userId);
      expect(await getUserBySessionToken(session.token)).toEqual({ userId });

      await revokeSession(session.token);
      expect(await getUserBySessionToken(session.token)).toBeNull();

      const s2 = await createSession(client, userId);
      await client.query(
        "UPDATE sessions SET expires_at = now() - interval '1s' WHERE token_hash IS NOT NULL",
      );
      expect(await getUserBySessionToken(s2.token)).toBeNull();

      const s3 = await createSession(client, userId);
      await client.query("UPDATE users SET status='SUSPENDED' WHERE id=$1", [
        userId,
      ]);
      expect(await getUserBySessionToken(s3.token)).toBeNull();
    });
  });
});
