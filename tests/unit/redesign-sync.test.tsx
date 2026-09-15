import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ScoreboardCharts } from "@/components/ScoreboardCharts";

const sampleCategories = [
  {
    slug: "welfare",
    name: "복지·노동",
    agreeCount: 100,
    disagreeCount: 50,
    totalCount: 150,
    postCount: 10,
    rank: 1,
  },
  {
    slug: "local",
    name: "지방·행정",
    agreeCount: 20,
    disagreeCount: 10,
    totalCount: 30,
    postCount: 4,
    rank: 2,
  },
];

describe("Supanova redesign sync", () => {
  it("ScoreboardCharts: purple 액센트 없고 찬반 라벨은 한국어만", () => {
    const html = renderToStaticMarkup(
      createElement(ScoreboardCharts, {
        categories: sampleCategories,
        ageBand: null,
      }),
    );
    expect(html).not.toMatch(/#8b5cf6|purple-/i);
    expect(html).not.toContain("Agree");
    expect(html).not.toContain("Disagree");
    expect(html).toContain("찬성");
    expect(html).toContain("반대");
    expect(html).toContain("실시간 여론 분석");
  });

  it("globals.css에 civic 토큰과 ink 표면이 있다", () => {
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toMatch(/--civic:\s*#0f766e/);
    expect(css).toMatch(/--background:\s*#f4f6f7/);
    expect(css).toContain("font-display");
  });

  it("layout: max-w-7xl 셸, main은 full-bleed 허용", () => {
    const layout = readFileSync("app/layout.tsx", "utf8");
    expect(layout).toContain("max-w-7xl");
    expect(layout).not.toMatch(/<main[^>]*max-w-5xl/);
    expect(layout).toContain("min-h-dvh");
    expect(layout).toContain("text-civic");
  });

  it("page: full-bleed hero·메트릭스·CTA 밴드 구조를 갖는다", () => {
    const page = readFileSync("app/page.tsx", "utf8");
    expect(page).toContain("min-h-[min(72dvh,640px)]");
    expect(page).toContain("카카오로 참여하기");
    expect(page).toContain("의견 하나면 집계에 반영됩니다");
    expect(page).toContain("총 참여표");
    expect(page).toContain("bg-civic-");
  });
});
