import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  splitHighlight,
  HighlightedText,
} from "@/components/HighlightedText";

describe("splitHighlight", () => {
  it("태그 없는 fragment는 단일 unmarked 세그먼트", () => {
    expect(splitHighlight("그냥 텍스트")).toEqual([
      { text: "그냥 텍스트", mark: false },
    ]);
  });

  it("mark 구간을 세그먼트로 분리", () => {
    expect(splitHighlight("a<mark>선거</mark>b")).toEqual([
      { text: "a", mark: false },
      { text: "선거", mark: true },
      { text: "b", mark: false },
    ]);
  });

  it("연속·복수 mark 처리", () => {
    expect(
      splitHighlight("<mark>청년</mark> <mark>주거</mark> 지원"),
    ).toEqual([
      { text: "청년", mark: true },
      { text: " ", mark: false },
      { text: "주거", mark: true },
      { text: " 지원", mark: false },
    ]);
  });

  it("열림 태그만 있으면 이후 전부 mark, 닫힘만 있으면 무시", () => {
    expect(splitHighlight("a<mark>b")).toEqual([
      { text: "a", mark: false },
      { text: "b", mark: true },
    ]);
    expect(splitHighlight("a</mark>b")).toEqual([
      { text: "a", mark: false },
      { text: "b", mark: false },
    ]);
  });

  it("빈 문자열은 빈 배열", () => {
    expect(splitHighlight("")).toEqual([]);
  });
});

describe("HighlightedText", () => {
  it("mark 구간을 <mark> 요소로 렌더", () => {
    const html = renderToStaticMarkup(
      createElement(HighlightedText, {
        fragment: "참정권 <mark>선거</mark> 연령 하향",
      }),
    );
    expect(html).toContain("<mark");
    expect(html).toContain(">선거</mark>");
    expect(html).toContain("참정권");
  });

  it("사용자 입력 HTML은 이스케이프(XSS 방지)", () => {
    const html = renderToStaticMarkup(
      createElement(HighlightedText, {
        fragment: '<img src=x onerror=alert(1)> <mark>정상</mark>',
      }),
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
    expect(html).toContain(">정상</mark>");
  });

  it("mark 없으면 원문만 출력", () => {
    const html = renderToStaticMarkup(
      createElement(HighlightedText, { fragment: "하이라이트 없음" }),
    );
    expect(html).toBe("하이라이트 없음");
  });
});
