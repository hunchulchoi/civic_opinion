import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { resetRateLimits } from "@/server/rateLimit";

// OpenSearch 클라이언트를 주입 가능한 fake로 교체한다.
const osState = {
  hits: [] as Array<{ _id: string; _source?: { title?: string } }>,
  fail: null as Error | null,
  lastRequest: null as { index: string; body: Record<string, unknown> } | null,
};

vi.mock("@/server/opensearch", () => ({
  getSearchClient: () => ({
    async search(req: { index: string; body: Record<string, unknown> }) {
      osState.lastRequest = req;
      if (osState.fail) throw osState.fail;
      return { body: { hits: { hits: osState.hits } } };
    },
  }),
  searchConfig: () => ({
    node: "http://fake:9200",
    requestTimeoutMs: 1000,
    readAlias: "posts-read",
    writeAlias: "posts-write",
    versionedIndex: (v: number) => `posts-v${v}`,
  }),
}));

import { GET as suggestGet } from "@/app/api/search/suggest/route";

function req(q: string) {
  return new NextRequest(`http://localhost:3000/api/search/suggest?${q}`);
}

async function getJson(q: string) {
  const res = await suggestGet(req(q));
  return { status: res.status, body: await res.json() };
}

beforeEach(() => {
  osState.hits = [];
  osState.fail = null;
  osState.lastRequest = null;
  resetRateLimits();
  delete process.env.SUGGEST_RATE_LIMIT;
});

afterEach(() => {
  delete process.env.SUGGEST_RATE_LIMIT;
});

describe("GET /api/search/suggest", () => {
  it("제목 추천을 중복 제거해 반환하고 posts-read alias로 조회", async () => {
    osState.hits = [
      { _id: "p1", _source: { title: "주거 안정 대책" } },
      { _id: "p2", _source: { title: "주거 안정 대책" } },
      { _id: "p3", _source: { title: "주거용 부동산 규제" } },
    ];
    const { status, body } = await getJson("q=" + encodeURIComponent("주거"));
    expect(status).toBe(200);
    expect(body.suggestions).toEqual(["주거 안정 대책", "주거용 부동산 규제"]);
    expect(osState.lastRequest?.index).toBe("posts-read");
    const mm = (
      osState.lastRequest!.body as {
        query: {
          bool: {
            must: Array<{ multi_match: { type: string; query: string } }>;
          };
        };
      }
    ).query.bool.must[0].multi_match;
    expect(mm.type).toBe("bool_prefix");
    expect(mm.query).toBe("주거");
  });

  it("category 필터가 OpenSearch 요청에 전달된다", async () => {
    await getJson("q=주거&category=welfare");
    const filter = (
      osState.lastRequest!.body as {
        query: { bool: { filter: unknown[] } };
      }
    ).query.bool.filter;
    expect(filter).toContainEqual({ term: { category_slug: "welfare" } });
    expect(filter).toContainEqual({ term: { status: "PUBLISHED" } });
  });

  it("q 누락·1자 → 400 VALIDATION", async () => {
    expect((await getJson("")).status).toBe(400);
    expect((await getJson("q=a")).status).toBe(400);
    const res = await getJson("q=a");
    expect(res.body.error).toBe("VALIDATION");
    // 유효하지 않은 요청은 OpenSearch를 호출하지 않는다
    expect(osState.lastRequest).toBeNull();
  });

  it("OpenSearch 장애 → 503 SEARCH_UNAVAILABLE", async () => {
    osState.fail = new Error("connect timeout");
    const res = await getJson("q=주거");
    expect(res.status).toBe(503);
    expect(res.body.error).toBe("SEARCH_UNAVAILABLE");
  });

  it("rate limit 초과 → 429 RATE_LIMITED", async () => {
    process.env.SUGGEST_RATE_LIMIT = "2";
    expect((await getJson("q=주거")).status).toBe(200);
    expect((await getJson("q=주거")).status).toBe(200);
    const res = await getJson("q=주거");
    expect(res.status).toBe(429);
    expect(res.body.error).toBe("RATE_LIMITED");
  });

  it("X-Forwarded-For 마지막 항목(신뢰 프록시 체인 말단)을 식별자로 사용", async () => {
    process.env.SUGGEST_RATE_LIMIT = "1";
    const withXff = (xff: string) =>
      suggestGet(
        new NextRequest("http://localhost:3000/api/search/suggest?q=주거", {
          headers: { "x-forwarded-for": xff },
        }),
      );
    // 클라이언트가 앞부분을 조작해도 프록시가 붙인 마지막 항목 기준으로 묶인다
    expect((await withXff("1.1.1.1, 9.9.9.9")).status).toBe(200);
    expect((await withXff("2.2.2.2, 9.9.9.9")).status).toBe(429);
    // 다른 말단 IP는 별도 버킷
    expect((await withXff("1.1.1.1, 8.8.8.8")).status).toBe(200);
  });

  it("SUGGEST_RATE_LIMIT가 비정상 값이면 기본 30으로 제한", async () => {
    process.env.SUGGEST_RATE_LIMIT = "abc";
    let last = 0;
    for (let i = 0; i < 31; i++) last = (await getJson("q=주거")).status;
    expect(last).toBe(429);
  });
});
