import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INVIEW_BOOTSTRAP_SRC } from "@/lib/inviewBootstrap";

describe("viewport motion CSS", () => {
  const css = readFileSync("app/globals.css", "utf8");

  it("바는 scaleX로 커지고 data-inview 전 pause한다", () => {
    expect(css).toContain("scaleX(0)");
    expect(css).toContain("scaleX(1)");
    expect(css).toContain("[data-inview-root]:not([data-inview]) .bar-grow");
    expect(css).toContain("animation-play-state: paused");
  });

  it("도넛도 data-inview 전 숨긴다", () => {
    expect(css).toContain("[data-inview-root]:not([data-inview]) .donut-seg");
    expect(css).toContain("stroke-dasharray: 0");
  });
});

describe("inview bootstrap", () => {
  it("뷰포트 진입 스크립트를 public에서 로드한다", () => {
    const js = readFileSync("public/inview-bootstrap.js", "utf8");
    expect(js).toContain("IntersectionObserver");
    expect(js).toContain("data-inview");
    expect(js).toContain("[data-inview-root]");
    expect(INVIEW_BOOTSTRAP_SRC).toBe("/inview-bootstrap.js");
    const layout = readFileSync("app/layout.tsx", "utf8");
    expect(layout).toContain("INVIEW_BOOTSTRAP_SRC");
  });
});
