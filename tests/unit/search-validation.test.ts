import { createHmac } from "node:crypto";
import { describe, it, expect } from "vitest";
import {
  listPostsSchema,
  effectiveSort,
  encodeSearchCursor,
  decodeSearchCursor,
  suggestQuerySchema,
  type SearchCursorCtx,
} from "@/server/validation/list";

const ctx: SearchCursorCtx = { q: "주거", category: "welfare", sort: "relevance" };

describe("listPostsSchema q·sort 검증", () => {
  it("q 없으면 기존 동작 유지: sort 기본 latest", () => {
    const p = listPostsSchema.parse({});
    expect(p.q).toBeUndefined();
    expect(effectiveSort(p)).toBe("latest");
  });

  it("q 2~100자 허용, 공백 정리", () => {
    const p = listPostsSchema.parse({ q: "  청년 주거  " });
    expect(p.q).toBe("청년 주거");
    expect(effectiveSort(p)).toBe("relevance");
  });

  it("q 1자·101자·빈 문자열·공백만 규칙", () => {
    expect(listPostsSchema.safeParse({ q: "a" }).success).toBe(false);
    expect(listPostsSchema.safeParse({ q: "x".repeat(101) }).success).toBe(false);
    // 빈 q·공백만 q는 검색 없음과 동일하게 처리
    expect(listPostsSchema.parse({ q: "" }).q).toBeUndefined();
    expect(listPostsSchema.parse({ q: "   " }).q).toBeUndefined();
  });

  it("q 있으면 relevance·latest만 허용, popular는 400", () => {
    expect(
      listPostsSchema.safeParse({ q: "주거", sort: "relevance" }).success,
    ).toBe(true);
    expect(
      listPostsSchema.safeParse({ q: "주거", sort: "latest" }).success,
    ).toBe(true);
    expect(
      listPostsSchema.safeParse({ q: "주거", sort: "popular" }).success,
    ).toBe(false);
  });

  it("q 없이 sort=relevance면 latest로 해석", () => {
    const p = listPostsSchema.parse({ sort: "relevance" });
    expect(effectiveSort(p)).toBe("latest");
  });
});

describe("suggestQuerySchema", () => {
  it("q 필수 2~100자, 공백 정리, limit 기본 8", () => {
    const p = suggestQuerySchema.parse({ q: "  청년 주  " });
    expect(p.q).toBe("청년 주");
    expect(p.limit).toBe(8);
    expect(p.category).toBeUndefined();
  });

  it("category·limit 허용, limit 상한 10", () => {
    const p = suggestQuerySchema.parse({
      q: "주거",
      category: "welfare",
      limit: "5",
    });
    expect(p).toMatchObject({ q: "주거", category: "welfare", limit: 5 });
    expect(suggestQuerySchema.safeParse({ q: "주거", limit: "11" }).success).toBe(false);
  });

  it("q 누락·1자·공백만 → 실패", () => {
    expect(suggestQuerySchema.safeParse({}).success).toBe(false);
    expect(suggestQuerySchema.safeParse({ q: "a" }).success).toBe(false);
    expect(suggestQuerySchema.safeParse({ q: "   " }).success).toBe(false);
  });
});

describe("search cursor 서명·검증", () => {
  it("round-trip: 인덱스·ctx·sort 값 보존", () => {
    const sort = [3.14, 1757000000000, "uuid-1"];
    const c = encodeSearchCursor("posts-read", sort, ctx);
    expect(decodeSearchCursor(c, "posts-read", ctx)).toEqual(sort);
  });

  it("다른 q·category·sort의 cursor 재사용 거부", () => {
    const c = encodeSearchCursor("posts-read", [1, 2], ctx);
    expect(
      decodeSearchCursor(c, "posts-read", { ...ctx, q: "다른검색" }),
    ).toBeNull();
    expect(
      decodeSearchCursor(c, "posts-read", { ...ctx, category: undefined }),
    ).toBeNull();
    expect(
      decodeSearchCursor(c, "posts-read", { ...ctx, sort: "latest" }),
    ).toBeNull();
  });

  it("ageBand가 다른 cursor 재사용 거부", () => {
    const withAge = { ...ctx, ageBand: "20s" };
    const c = encodeSearchCursor("posts-read", [1, 2], withAge);
    expect(decodeSearchCursor(c, "posts-read", withAge)).toEqual([1, 2]);
    expect(
      decodeSearchCursor(c, "posts-read", { ...withAge, ageBand: "30s" }),
    ).toBeNull();
    expect(decodeSearchCursor(c, "posts-read", ctx)).toBeNull();
  });

  it("인덱스 불일치·손상·형식 오류 → null", () => {
    const c = encodeSearchCursor("posts-read", [1, 2], ctx);
    expect(decodeSearchCursor(c, "posts-v2-read", ctx)).toBeNull();
    expect(decodeSearchCursor("%%%", "posts-read", ctx)).toBeNull();
    expect(decodeSearchCursor(undefined, "posts-read", ctx)).toBeNull();
    // offset cursor 형식은 거부
    const offset = Buffer.from(JSON.stringify({ o: 20 })).toString("base64url");
    expect(decodeSearchCursor(offset, "posts-read", ctx)).toBeNull();
  });

  it("서명 없는·위변조된 payload 거부", () => {
    const c = encodeSearchCursor("posts-read", [1, 2], ctx);
    const body = c.split(".")[0];
    // 서명 제거 → 거부
    expect(decodeSearchCursor(body, "posts-read", ctx)).toBeNull();
    // sort 값 변조 → 서명 불일치로 거부
    const forged = `${Buffer.from(JSON.stringify({ v: "posts-read", s: [999, 2], x: "x" })).toString("base64url")}.AAAA`;
    expect(decodeSearchCursor(forged, "posts-read", ctx)).toBeNull();
    // 서명은 맞지만 s 형식 불량(객체 포함) → 거부
    const raw = JSON.stringify({ v: "posts-read", s: [{ evil: 1 }], x: "" });
    const b = Buffer.from(raw).toString("base64url");
    const sig = createHmac("sha256", "civic-opinion-search-cursor-v1")
      .update(b)
      .digest("base64url")
      .slice(0, 24);
    expect(decodeSearchCursor(`${b}.${sig}`, "posts-read", ctx)).toBeNull();
  });
});
