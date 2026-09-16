import { describe, it, expect } from "vitest";
import { visibleSuggestions } from "@/components/SearchCombobox";

describe("visibleSuggestions", () => {
  const sug = { q: "주거", items: ["주거 안정 대책", "주거용 부동산 규제"] };

  it("응답 query가 현재 입력(trim 일치)과 같을 때만 항목 노출", () => {
    expect(visibleSuggestions(sug, "주거")).toEqual(sug.items);
    expect(visibleSuggestions(sug, " 주거  ")).toEqual(sug.items);
  });

  it("입력이 더 진행됐으면 이전 추천은 숨긴다(stale 방지)", () => {
    expect(visibleSuggestions(sug, "주거용")).toEqual([]);
    expect(visibleSuggestions(sug, "")).toEqual([]);
    expect(visibleSuggestions(sug, "선거")).toEqual([]);
  });
});
