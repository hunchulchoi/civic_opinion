import { describe, it, expect } from "vitest";
import {
  listPostsSchema,
  effectiveSort,
  encodeSearchCursor,
  decodeSearchCursor,
} from "@/server/validation/list";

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

  it("q 1자·101자·빈 문자열 규칙", () => {
    expect(listPostsSchema.safeParse({ q: "a" }).success).toBe(false);
    expect(listPostsSchema.safeParse({ q: "x".repeat(101) }).success).toBe(false);
    // 빈 q는 검색 없음과 동일하게 처리
    const p = listPostsSchema.parse({ q: "" });
    expect(p.q).toBeUndefined();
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

describe("search cursor 인코딩·디코딩", () => {
  it("round-trip: 인덱스·sort 값 보존", () => {
    const sort = [3.14, 1757000000000, "uuid-1"];
    const c = encodeSearchCursor("posts-read", sort);
    expect(decodeSearchCursor(c, "posts-read")).toEqual(sort);
  });

  it("인덱스 불일치·손상·형식 오류 → null", () => {
    const c = encodeSearchCursor("posts-read", [1, 2]);
    expect(decodeSearchCursor(c, "posts-v2-read")).toBeNull();
    expect(decodeSearchCursor("%%%", "posts-read")).toBeNull();
    expect(decodeSearchCursor(undefined, "posts-read")).toBeNull();
    // offset cursor와 형식이 달라 s 배열 없으면 null
    const offset = Buffer.from(JSON.stringify({ o: 20 })).toString("base64url");
    expect(decodeSearchCursor(offset, "posts-read")).toBeNull();
  });
});
