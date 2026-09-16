import { describe, it, expect } from "vitest";
import {
  buildSuggestQuery,
  searchSuggestions,
  type PostSearchClient,
} from "@/features/posts/search";

const base = { q: "주거", limit: 8 };

describe("buildSuggestQuery", () => {
  it("title bool_prefix + operator and + PUBLISHED 필터", () => {
    const body = buildSuggestQuery({ ...base }) as {
      size: number;
      _source: string[];
      track_total_hits: boolean;
      query: {
        bool: {
          must: Array<{
            multi_match: {
              fields: string[];
              query: string;
              type: string;
              operator: string;
            };
          }>;
          filter: Array<{ term: Record<string, string> }>;
        };
      };
      sort: unknown[];
    };
    const mm = body.query.bool.must[0].multi_match;
    expect(mm.fields).toEqual(["title"]);
    expect(mm.query).toBe("주거");
    expect(mm.type).toBe("bool_prefix");
    expect(mm.operator).toBe("and");
    expect(body.query.bool.filter).toEqual([
      { term: { status: "PUBLISHED" } },
    ]);
    expect(body._source).toEqual(["title"]);
    expect(body.track_total_hits).toBe(false);
    // 중복 제거 여유분을 위해 limit보다 크게 조회
    expect(body.size).toBeGreaterThan(base.limit);
    expect(body.sort).toEqual([
      { _score: "desc" },
      { created_at: "desc" },
    ]);
  });

  it("category 필터 추가", () => {
    const body = buildSuggestQuery({ ...base, category: "welfare" }) as {
      query: { bool: { filter: unknown[] } };
    };
    expect(body.query.bool.filter).toContainEqual({
      term: { category_slug: "welfare" },
    });
  });
});

function fakeClient(
  hits: Array<{ _id: string; _source?: { title?: string } }>,
): PostSearchClient {
  return {
    async search() {
      return { body: { hits: { hits } } };
    },
  } as unknown as PostSearchClient;
}

describe("searchSuggestions", () => {
  it("_source.title을 순서대로 반환", async () => {
    const client = fakeClient([
      { _id: "p1", _source: { title: "주거 안정 대책" } },
      { _id: "p2", _source: { title: "주거용 부동산 규제" } },
    ]);
    const r = await searchSuggestions(client, "posts-read", base);
    expect(r).toEqual(["주거 안정 대책", "주거용 부동산 규제"]);
  });

  it("중복·공백·누락 제목 제거 후 limit까지", async () => {
    const client = fakeClient([
      { _id: "p1", _source: { title: "같은 제목" } },
      { _id: "p2", _source: { title: "같은 제목" } },
      { _id: "p3", _source: { title: "  " } },
      { _id: "p4", _source: {} },
      { _id: "p5" },
      { _id: "p6", _source: { title: " 다른 제목 " } },
      { _id: "p7", _source: { title: "세번째" } },
    ]);
    const r = await searchSuggestions(client, "posts-read", {
      ...base,
      limit: 2,
    });
    expect(r).toEqual(["같은 제목", "다른 제목"]);
  });

  it("hits 없으면 빈 배열", async () => {
    const client = {
      async search() {
        return { body: {} };
      },
    } as unknown as PostSearchClient;
    expect(await searchSuggestions(client, "posts-read", base)).toEqual([]);
  });

  it("OpenSearch 오류는 호출자에게 전파", async () => {
    const client = {
      async search() {
        throw new Error("connect ECONNREFUSED");
      },
    } as unknown as PostSearchClient;
    await expect(
      searchSuggestions(client, "posts-read", base),
    ).rejects.toThrow("ECONNREFUSED");
  });
});
