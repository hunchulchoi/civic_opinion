import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VoteButtons } from "@/app/posts/[postId]/VoteButtons";
import { getSessionState } from "@/features/auth/sessionState";
import { getLatestManifestDay } from "@/features/aggregation/latest";
import type { Queryable } from "@/server/migrate";

describe("1차 점검 보완", () => {
  it("비로그인 상세는 투표 버튼 대신 로그인 안내를 보인다", () => {
    const html = renderToStaticMarkup(
      createElement(VoteButtons, {
        postId: "post-1",
        initialAgree: 3,
        initialDisagree: 1,
        canVote: false,
      }),
    );

    expect(html).toContain("투표하려면 카카오 로그인이 필요합니다.");
    expect(html).toContain("/api/auth/kakao/start?returnTo=/posts/post-1");
    expect(html).not.toContain('aria-label="찬반 선택"');
  });

  it("비로그인 글쓰기는 서버 리다이렉트 예외 없이 로그인 화면을 안내한다", () => {
    const source = readFileSync("app/posts/new/page.tsx", "utf8");
    expect(source).toContain("로그인이 필요한 기능입니다.");
    expect(source).toContain("/api/auth/kakao/start?returnTo=/posts/new");
    expect(source).not.toContain('redirect("/api/auth/kakao/start?returnTo=/posts/new")');
  });

  it("일별 무결성 증명 링크는 조회 가능한 날짜를 포함한다", () => {
    const source = readFileSync("app/layout.tsx", "utf8");
    expect(source).toContain("/api/manifests/verify?day=${manifestDay}");
  });

  it("390px 이하에서는 찬반 버튼을 세로로 배치한다", () => {
    const source = readFileSync("app/posts/[postId]/VoteButtons.tsx", "utf8");
    expect(source).toContain("max-[390px]:flex-col");
  });

  it("세션 조회 장애는 비로그인과 구분한다", async () => {
    await expect(getSessionState(async () => null)).resolves.toEqual({ kind: "guest" });
    await expect(getSessionState(async () => ({ userId: "user-1" }))).resolves.toEqual({
      kind: "user",
      user: { userId: "user-1" },
    });
    await expect(getSessionState(async () => { throw new Error("db unavailable"); })).resolves.toEqual({
      kind: "unavailable",
    });
  });

  it("가장 최신 manifest 날짜만 검증 링크에 사용한다", async () => {
    const db = {
      query: async () => ({ rows: [{ day: "2026-09-14" }] }),
    } as unknown as Queryable;
    await expect(getLatestManifestDay(db)).resolves.toBe("2026-09-14");
    const emptyDb = { query: async () => ({ rows: [] }) } as unknown as Queryable;
    await expect(getLatestManifestDay(emptyDb)).resolves.toBeNull();
  });
});
