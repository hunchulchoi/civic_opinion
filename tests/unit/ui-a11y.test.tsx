import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  LoadingState,
  EmptyState,
  ErrorState,
  SessionBanner,
} from "@/components/ui";
import { VoteButtons } from "@/app/posts/[postId]/VoteButtons";
import { PostSearchForm } from "@/components/PostSearchForm";

describe("상태 구성요소 접근성", () => {
  it("LoadingState role=status + aria-live", () => {
    const html = renderToStaticMarkup(createElement(LoadingState));
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
  });

  it("EmptyState role=status + 제목", () => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, { title: "결과 없음" }),
    );
    expect(html).toContain('role="status"');
    expect(html).toContain("결과 없음");
  });

  it("ErrorState role=alert", () => {
    const html = renderToStaticMarkup(
      createElement(ErrorState, { detail: "x" }),
    );
    expect(html).toContain('role="alert"');
  });

  it("SessionBanner role=alert + 로그인 링크", () => {
    const html = renderToStaticMarkup(createElement(SessionBanner));
    expect(html).toContain('role="alert"');
    expect(html).toContain("/api/auth/kakao/start");
  });

  it("VoteButtons: 그룹 레이블·aria-pressed·폴링 카운트", () => {
    const html = renderToStaticMarkup(
      createElement(VoteButtons, {
        postId: "p",
        initialAgree: 3,
        initialDisagree: 1,
      }),
    );
    expect(html).toContain('aria-label="찬반 선택"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("aria-live");
    expect(html).toContain(">3<");
  });

  it("PostSearchForm: role=search·aria-label·길이 제한·초기화 링크", () => {
    const html = renderToStaticMarkup(
      createElement(PostSearchForm, {
        q: "주거",
        category: "welfare",
        resetHref: "/posts?category=welfare",
      }),
    );
    expect(html).toContain('role="search"');
    expect(html).toContain('aria-label="의견 검색"');
    expect(html).toContain('type="search"');
    expect(html).toContain('minLength="2"');
    expect(html).toContain('maxLength="100"');
    expect(html).toContain("초기화");
    // 활성 필터는 hidden input으로 보존
    expect(html).toContain('name="category"');
  });

  it("PostSearchForm: 자동완성 combobox 접근성 속성", () => {
    const html = renderToStaticMarkup(
      createElement(PostSearchForm, {
        q: "주거",
        resetHref: "/posts",
      }),
    );
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-autocomplete="list"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="');
    expect(html).toContain('autoComplete="off"');
    // SSR 초기 렌더에는 suggestion listbox가 없다
    expect(html).not.toContain('role="listbox"');
  });
});
