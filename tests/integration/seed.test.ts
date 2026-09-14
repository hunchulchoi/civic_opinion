import { describe, it, expect, vi } from "vitest";
import type { Client } from "pg";
import { withTestSchema } from "../helpers/dbSchema";
import { migrateUp } from "@/server/migrate";
import { seedDemoData } from "@/server/seed";

const runIfDb = process.env.DATABASE_URL ? describe : describe.skip;

let dbClient: Client;
vi.mock("@/server/db", () => ({
  query: (text: string, params?: unknown[]) => dbClient.query(text, params),
}));

async function freshDb(fn: (client: Client) => Promise<void>) {
  await withTestSchema(async (client) => {
    dbClient = client;
    await migrateUp(client);
    await fn(client);
  });
}

runIfDb("seedDemoData (integration)", () => {
  it(
    "데모용 가짜 데이터를 왕창 생성하고 카테고리·연령대별 투표가 정상 반영된다",
    async () => {
      await freshDb(async (client) => {
        const summary = await seedDemoData(client);

      expect(summary.usersCount).toBeGreaterThanOrEqual(50);
      expect(summary.postsCount).toBeGreaterThanOrEqual(20);
      expect(summary.votesCount).toBeGreaterThanOrEqual(200);

      // 카테고리별로 게시글과 투표가 모두 존재하는지 확인
      const catCounts = await client.query<{ slug: string; posts: string; votes: string }>(
        `SELECT c.slug,
                COUNT(DISTINCT p.id) AS posts,
                COUNT(DISTINCT v.id) AS votes
           FROM categories c
           LEFT JOIN posts p ON p.category_id = c.id
           LEFT JOIN votes v ON v.post_id = p.id
          WHERE c.status = 'ACTIVE'
          GROUP BY c.slug`,
      );
      expect(catCounts.rows.length).toBe(4);
      for (const row of catCounts.rows) {
        expect(Number(row.posts)).toBeGreaterThanOrEqual(4);
        expect(Number(row.votes)).toBeGreaterThanOrEqual(20);
      }

      // 연령대별 프로필이 고르게 분포되어 있는지 확인
      const ageDistribution = await client.query<{ age_band: string; count: string }>(
        `SELECT age_band, COUNT(*) AS count
           FROM profiles
          WHERE age_band IS NOT NULL
          GROUP BY age_band`,
      );
      const bands = new Set(ageDistribution.rows.map((r) => r.age_band));
      expect(bands.has("10대")).toBe(true);
      expect(bands.has("20대")).toBe(true);
      expect(bands.has("30대")).toBe(true);
      expect(bands.has("40대")).toBe(true);
      expect(bands.has("50대")).toBe(true);
      expect(bands.has("60대")).toBe(true);
      expect(bands.has("70대")).toBe(true);
      expect(bands.has("80대 이상")).toBe(true);

      // 재실행 시에도 멱등하게 에러 없이 통과하는지 확인
      await expect(seedDemoData(client)).resolves.toBeDefined();

      // clean 옵션 실행 확인
      const cleanSummary = await seedDemoData(client, { clean: true });
      expect(cleanSummary.usersCount).toBeGreaterThanOrEqual(50);
      expect(cleanSummary.postsCount).toBeGreaterThanOrEqual(20);
      expect(cleanSummary.votesCount).toBeGreaterThanOrEqual(200);

      // vote_events 테이블의 불변 감사 로그 정합성 검증
      const voteEventsCount = await client.query<{ count: string }>(
        "SELECT count(*) FROM vote_events WHERE post_id IN (SELECT id FROM posts WHERE id::text LIKE '00000000-0000-4000-d100-%')",
      );
      expect(Number(voteEventsCount.rows[0].count)).toBe(cleanSummary.votesCount);
    });
  }, 20000);
});

