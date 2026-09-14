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
import { createSession, SESSION_COOKIE } from "@/features/auth/session";
import { POST as postsPost } from "@/app/api/posts/route";
import { resetRateLimits } from "@/server/rateLimit";

function authedReq(token: string, payload: unknown) {
  const req = new NextRequest("http://localhost:3000/api/posts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  req.cookies.set(SESSION_COOKIE, token);
  return req;
}

const validBody = {
  title: "선거제도 개편이 필요하다",
  body: "비례대표 확대와 지역구 축소에 대한 의견을 나누고 싶습니다.",
  category: "election",
  showAgeBand: true,
};

async function freshDb(fn: (client: Client) => Promise<void>) {
  await withTestSchema(async (client) => {
    dbClient = client;
    await migrateUp(client);
    await fn(client);
  });
}

runIfDb("POST /api/posts (integration)", () => {
  it("비로그인 401", async () => {
    const res = await postsPost(
      new NextRequest("http://localhost:3000/api/posts", {
        method: "POST",
        body: JSON.stringify(validBody),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("정상 작성 → 201 + postId + 상세 redirectTo, DB에 PUBLISHED로 저장", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-post" });
      const { token } = await createSession(client, userId);

      const res = await postsPost(authedReq(token, validBody));
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.postId).toBeTruthy();
      expect(body.redirectTo).toBe(`/posts/${body.postId}`);

      const row = await client.query(
        "SELECT title, status, show_age_band FROM posts WHERE id=$1",
        [body.postId],
      );
      expect(row.rows[0]).toMatchObject({
        title: validBody.title,
        status: "PUBLISHED",
        show_age_band: true,
      });
    });
  });

  it("제목·본문 길이 경계와 허용값 검증", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-val" });
      const { token } = await createSession(client, userId);

      const cases: Array<[Partial<typeof validBody>, number]> = [
        [{ title: "선거" }, 201],
        [{ title: "a".repeat(101) }, 400],
        [{ title: "  " }, 400],
        [{ body: "짧다" }, 400],
        [{ body: "b".repeat(5001) }, 400],
        [{ category: "no-such" }, 400],
        [{ category: "local" }, 201],
      ];
      for (const [patch, expected] of cases) {
        const res = await postsPost(authedReq(token, { ...validBody, ...patch }));
        expect(res.status, JSON.stringify(patch)).toBe(expected);
      }

      await client.query(
        "UPDATE categories SET status='INACTIVE' WHERE slug='local'",
      );
      const res = await postsPost(
        authedReq(token, { ...validBody, category: "local" }),
      );
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe("INVALID_CATEGORY");
    });
  });

  it("정지 회원은 401로 차단된다", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-susp" });
      const { token } = await createSession(client, userId);
      await client.query("UPDATE users SET status='SUSPENDED' WHERE id=$1", [
        userId,
      ]);
      const res = await postsPost(authedReq(token, validBody));
      expect(res.status).toBe(401);
    });
  });

  it("HTML 본문은 이스케이프 없이 평문으로 저장된다(XSS는 렌더링에서 방어)", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-xss" });
      const { token } = await createSession(client, userId);
      const xss = { ...validBody, body: "<script>alert(1)</script> 를 본문에 넣은 의견" };
      const res = await postsPost(authedReq(token, xss));
      expect(res.status).toBe(201);
      const { postId } = await res.json();
      const row = await client.query("SELECT body FROM posts WHERE id=$1", [
        postId,
      ]);
      expect(row.rows[0].body).toBe(xss.body);
    });
  });

  it("만료된 세션으로 작성 시 401 (E5)", async () => {
    await freshDb(async (client) => {
      const { userId } = await provisionKakaoUser({ subject: "k-exp" });
      const { token } = await createSession(client, userId);
      await client.query(
        "UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id=$1",
        [userId],
      );
      const res = await postsPost(authedReq(token, validBody));
      expect(res.status).toBe(401);
    });
  });

  it("작성 속도 제한 초과 시 429 (E7)", async () => {
    await freshDb(async (client) => {
      process.env.POST_RATE_LIMIT = "2";
      resetRateLimits();
      try {
        const { userId } = await provisionKakaoUser({ subject: "k-rl" });
        const { token } = await createSession(client, userId);
        const statuses: number[] = [];
        for (let i = 0; i < 3; i++) {
          const res = await postsPost(authedReq(token, validBody));
          statuses.push(res.status);
        }
        expect(statuses).toEqual([201, 201, 429]);
      } finally {
        delete process.env.POST_RATE_LIMIT;
        resetRateLimits();
      }
    });
  });
});
