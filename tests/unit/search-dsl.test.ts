import { describe, it, expect } from "vitest";
import {
  buildSearchQuery,
  searchPostIds,
  type PostSearchClient,
} from "@/features/posts/search";

const base = { q: "청년 주거 지원", limit: 20 };

describe("buildSearchQuery", () => {
  it("제목 가중치 multi_match + PUBLISHED 필터, size=limit+1", () => {
    const body = buildSearchQuery({ ...base }) as {
      size: number;
      query: {
        bool: {
          must: Array<{ multi_match: { fields: string[]; query: string } }>;
          filter: Array<{ term: Record<string, string> }>;
        };
      };
      sort: unknown[];
    };
    expect(body.size).toBe(21);
    const mm = body.query.bool.must[0].multi_match;
    expect(mm.fields).toEqual(["title^4", "body"]);
    expect(mm.query).toBe("청년 주거 지원");
    expect(body.query.bool.filter).toEqual([
      { term: { status: "PUBLISHED" } },
    ]);
  });

  it("category 필터 추가, 관련도순·최신순 정렬", () => {
    const rel = buildSearchQuery({ ...base, category: "welfare", sort: "relevance" }) as {
      query: { bool: { filter: unknown[] } };
      sort: unknown[];
    };
    expect(rel.query.bool.filter).toContainEqual({
      term: { category_slug: "welfare" },
    });
    expect(rel.sort).toEqual([
      { _score: "desc" },
      { created_at: "desc" },
      { post_id: "desc" },
    ]);

    const latest = buildSearchQuery({ ...base, sort: "latest" }) as {
      sort: unknown[];
    };
    expect(latest.sort).toEqual([
      { created_at: "desc" },
      { post_id: "desc" },
    ]);
  });

  it("searchAfter 있으면 search_after 포함", () => {
    const body = buildSearchQuery({
      ...base,
      searchAfter: [1.5, 123, "p-9"],
    }) as { search_after: unknown[] };
    expect(body.search_after).toEqual([1.5, 123, "p-9"]);
  });

  it("title·body에 <mark> 하이라이트 요청 포함", () => {
    const body = buildSearchQuery({ ...base }) as {
      highlight: {
        pre_tags: string[];
        post_tags: string[];
        fields: Record<string, unknown>;
      };
    };
    expect(body.highlight.pre_tags).toEqual(["<mark>"]);
    expect(body.highlight.post_tags).toEqual(["</mark>"]);
    expect(Object.keys(body.highlight.fields)).toEqual(
      expect.arrayContaining(["title", "body"]),
    );
    // 제목은 전체 필드, 본문은 fragment로 반환
    expect(body.highlight.fields.title).toMatchObject({
      number_of_fragments: 0,
    });
  });
});

function fakeClient(hits: Array<{ _id: string; sort?: unknown[] }>): PostSearchClient {
  return {
    async search() {
      return { body: { hits: { hits } } };
    },
  } as unknown as PostSearchClient;
}

describe("searchPostIds", () => {
  it("hit 순서대로 ID 반환, limit 이하면 nextSort null", async () => {
    const client = fakeClient([
      { _id: "p1", sort: [2, 100, "p1"] },
      { _id: "p2", sort: [1, 90, "p2"] },
    ]);
    const r = await searchPostIds(client, "posts-read", { ...base, limit: 2 });
    expect(r.ids).toEqual(["p1", "p2"]);
    expect(r.nextSort).toBeNull();
  });

  it("hit의 highlight를 _id 기준 맵으로 반환", async () => {
    const client = {
      async search() {
        return {
          body: {
            hits: {
              hits: [
                {
                  _id: "p1",
                  sort: [2, 100, "p1"],
                  highlight: {
                    title: ["<mark>선거</mark> 연령 하향"],
                    body: ["…<mark>선거</mark>일 유급휴일…"],
                  },
                },
                { _id: "p2", sort: [1, 90, "p2"] },
              ],
            },
          },
        };
      },
    } as unknown as PostSearchClient;
    const r = await searchPostIds(client, "posts-read", { ...base, limit: 2 });
    expect(r.highlights.p1).toEqual({
      title: ["<mark>선거</mark> 연령 하향"],
      body: ["…<mark>선거</mark>일 유급휴일…"],
    });
    expect(r.highlights.p2).toBeUndefined();
  });

  it("highlight fragment에서 <mark> 외 태그는 제거된다", async () => {
    const client = {
      async search() {
        return {
          body: {
            hits: {
              hits: [
                {
                  _id: "p1",
                  sort: [2, 100, "p1"],
                  highlight: {
                    title: [
                      '<img src=x onerror="alert(1)"><mark>선거</mark> <b>강조</b>',
                    ],
                    body: ["<script>alert(1)</script>본문 <mark>선거</mark>"],
                  },
                },
              ],
            },
          },
        };
      },
    } as unknown as PostSearchClient;
    const r = await searchPostIds(client, "posts-read", { ...base, limit: 1 });
    expect(r.highlights.p1.title).toEqual(["<mark>선거</mark> 강조"]);
    // 태그는 제거되고 태그 안 텍스트는 무력한 문자열로 남는다
    expect(r.highlights.p1.body).toEqual(["alert(1)본문 <mark>선거</mark>"]);
  });

  it("limit+1 hit면 다음 페이지 cursor는 limit번째 hit의 sort", async () => {
    const client = fakeClient([
      { _id: "p1", sort: [3, 100, "p1"] },
      { _id: "p2", sort: [2, 90, "p2"] },
      { _id: "p3", sort: [1, 80, "p3"] },
    ]);
    const r = await searchPostIds(client, "posts-read", { ...base, limit: 2 });
    expect(r.ids).toEqual(["p1", "p2"]);
    expect(r.nextSort).toEqual([2, 90, "p2"]);
  });

  it("hit에 sort 없으면 post_id로 안정화되지 않으므로 cursor 없음", async () => {
    const client = fakeClient([
      { _id: "p1" },
      { _id: "p2" },
      { _id: "p3" },
    ]);
    const r = await searchPostIds(client, "posts-read", { ...base, limit: 2 });
    expect(r.ids).toEqual(["p1", "p2"]);
    expect(r.nextSort).toBeNull();
  });

  it("OpenSearch 오류는 호출자에게 전파(503 매핑은 상위에서)", async () => {
    const client = {
      async search() {
        throw new Error("connect ECONNREFUSED");
      },
    } as unknown as PostSearchClient;
    await expect(
      searchPostIds(client, "posts-read", base),
    ).rejects.toThrow("ECONNREFUSED");
  });
});
