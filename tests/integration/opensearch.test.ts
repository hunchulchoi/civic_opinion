import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomBytes } from "node:crypto";
import { getSearchClient, POSTS_INDEX_SETTINGS } from "@/server/opensearch";
import { buildSearchQuery, searchPostIds } from "@/features/posts/search";

const runIfOs = process.env.OPENSEARCH_URL ? describe : describe.skip;

const INDEX = `test-posts-${randomBytes(4).toString("hex")}`;
const client = getSearchClient();

const DOCS = [
  {
    post_id: "p-title-match",
    title: "청년주택 공급을 확대해야 한다",
    body: "교통 접근성이 좋은 역세권 중심으로 논의하자.",
    category_slug: "welfare",
    status: "PUBLISHED",
    created_at: "2026-09-01T00:00:00Z",
    updated_at: "2026-09-01T00:00:00Z",
  },
  {
    post_id: "p-body-match",
    title: "도심 공급 정책 제안",
    body: "청년주택을 포함한 공공임대 물량을 늘리자.",
    category_slug: "realestate",
    status: "PUBLISHED",
    created_at: "2026-09-02T00:00:00Z",
    updated_at: "2026-09-02T00:00:00Z",
  },
  {
    post_id: "p-hidden",
    title: "청년주택 숨김 글",
    body: "이 글은 숨김 처리되었다.",
    category_slug: "welfare",
    status: "HIDDEN",
    created_at: "2026-09-03T00:00:00Z",
    updated_at: "2026-09-03T00:00:00Z",
  },
];

async function refresh() {
  await client.indices.refresh({ index: INDEX });
}

runIfOs("OpenSearch + nori (real cluster)", () => {
  beforeAll(async () => {
    await client.indices.create({ index: INDEX, body: POSTS_INDEX_SETTINGS });
    await client.bulk({
      index: INDEX,
      body: DOCS.flatMap((d) => [{ index: { _id: d.post_id } }, d]),
      refresh: true,
    });
  });

  afterAll(async () => {
    await client.indices.delete({ index: INDEX }).catch(() => {});
  });

  it("nori analyzer가 복합명사·조사를 분해한다", async () => {
    const res = await client.indices.analyze({
      index: INDEX,
      body: { analyzer: "ko_index", text: "청년주택을 분양합니다" },
    });
    const tokens = res.body.tokens.map(
      (t: { token: string }) => t.token,
    );
    // decompound_mode=mixed: 청년주택 → 청년주택 + 청년 + 주택
    expect(tokens).toContain("청년");
    expect(tokens).toContain("주택");
    // 조사 '을'·서술어 어미는 stoptags로 제거
    expect(tokens).not.toContain("을");
  });

  it("제목 일치가 본문 일치보다 높은 점수를 받는다", async () => {
    await refresh();
    const r = await client.search({
      index: INDEX,
      body: buildSearchQuery({ q: "청년주택", limit: 10 }),
    });
    const hits = r.body.hits.hits as Array<{ _id: string; _score: number }>;
    expect(hits.map((h) => h._id)).toEqual(["p-title-match", "p-body-match"]);
    expect(hits[0]._score).toBeGreaterThan(hits[1]._score);
  });

  it("PUBLISHED만 검색되고 카테고리 필터가 동작한다", async () => {
    const r = await searchPostIds(client, INDEX, {
      q: "청년주택",
      category: "welfare",
      sort: "relevance",
      limit: 10,
    });
    expect(r.ids).toEqual(["p-title-match"]);
    expect(r.ids).not.toContain("p-hidden");
  });

  it("search_after 페이지네이션: 중복·누락 없음", async () => {
    const p1 = await searchPostIds(client, INDEX, {
      q: "청년주택",
      sort: "relevance",
      limit: 1,
    });
    expect(p1.ids).toEqual(["p-title-match"]);
    expect(p1.nextSort).toBeTruthy();

    const p2 = await searchPostIds(client, INDEX, {
      q: "청년주택",
      sort: "relevance",
      limit: 10,
      searchAfter: p1.nextSort!,
    });
    expect(p2.ids).toEqual(["p-body-match"]);
  });

  it("최신순 정렬은 created_at 내림차순", async () => {
    const r = await searchPostIds(client, INDEX, {
      q: "청년주택",
      sort: "latest",
      limit: 10,
    });
    // p-hidden은 필터로 제외, 나머지 created_at desc
    expect(r.ids).toEqual(["p-body-match", "p-title-match"]);
  });
});
