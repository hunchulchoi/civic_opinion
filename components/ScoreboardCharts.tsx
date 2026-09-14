"use client";

import { useState } from "react";

export interface ScoreboardCategory {
  slug: string;
  name: string;
  agreeCount: number;
  disagreeCount: number;
  totalCount: number;
  postCount: number;
  rank: number;
}

interface ScoreboardChartsProps {
  categories: ScoreboardCategory[];
  ageBand: string | null;
}

const CATEGORY_META: Record<
  string,
  { color: string; bg: string; text: string; stroke: string }
> = {
  welfare: {
    color: "#10b981",
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    stroke: "stroke-emerald-500",
  },
  realestate: {
    color: "#f59e0b",
    bg: "bg-amber-50",
    text: "text-amber-800",
    stroke: "stroke-amber-500",
  },
  election: {
    color: "#3b82f6",
    bg: "bg-blue-50",
    text: "text-blue-700",
    stroke: "stroke-blue-500",
  },
  local: {
    color: "#8b5cf6",
    bg: "bg-purple-50",
    text: "text-purple-800",
    stroke: "stroke-purple-500",
  },
};

function computeDonutSegments(
  categories: ScoreboardCategory[],
  totalAllVotes: number,
  circumference: number,
) {
  let accumulatedOffset = 0;
  return categories.map((c) => {
    const ratio = totalAllVotes > 0 ? c.totalCount / totalAllVotes : 0;
    const strokeDash = ratio * circumference;
    const strokeDashoffset = -accumulatedOffset;
    accumulatedOffset += strokeDash;
    const meta = CATEGORY_META[c.slug] ?? {
      color: "#94a3b8",
      bg: "bg-slate-100",
      text: "text-slate-700",
      stroke: "stroke-slate-400",
    };
    return {
      ...c,
      ratio,
      percent: Math.round(ratio * 100),
      strokeDasharray: `${strokeDash} ${circumference - strokeDash}`,
      strokeDashoffset,
      meta,
    };
  });
}

export function ScoreboardCharts({
  categories,
  ageBand,
}: ScoreboardChartsProps) {
  const [activeSlug, setActiveSlug] = useState<string | null>(null);

  const totalAllVotes = categories.reduce((sum, c) => sum + c.totalCount, 0);
  const maxCategoryVotes = Math.max(...categories.map((c) => c.totalCount), 1);

  // SVG Donut Chart Constants
  const radius = 68;
  const circumference = 2 * Math.PI * radius; // ~427.25

  const donutSegments = computeDonutSegments(categories, totalAllVotes, circumference);

  return (
    <section
      aria-label="스코어보드 시각화 차트"
      className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-8 shadow-sm space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <svg
              className="h-5 w-5 text-blue-600"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
              />
            </svg>
            실시간 여론 분석 차트
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {ageBand
              ? `${ageBand} 유권자의 카테고리별 찬반 동향 및 참여 비중`
              : "전체 시민의 카테고리별 찬반 동향 및 참여 비중"}
          </p>
        </div>
        <div className="inline-flex items-center gap-3 text-xs font-semibold self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 text-blue-700">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            찬성 (Agree)
          </span>
          <span className="inline-flex items-center gap-1.5 text-red-700">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
            반대 (Disagree)
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Comparative Bar Chart (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            분야별 찬성 vs 반대 투표 분포
          </h3>

          <div className="space-y-4">
            {categories.map((c) => {
              const agreePercent =
                c.totalCount > 0
                  ? Math.round((c.agreeCount / c.totalCount) * 100)
                  : 50;
              const disagreePercent =
                c.totalCount > 0 ? 100 - agreePercent : 50;
              const volumeRatio = (c.totalCount / maxCategoryVotes) * 100;
              const isHovered = activeSlug === c.slug;

              return (
                <div
                  key={c.slug}
                  onMouseEnter={() => setActiveSlug(c.slug)}
                  onMouseLeave={() => setActiveSlug(null)}
                  className={`rounded-2xl border p-3.5 sm:p-4 transition-all ${
                    isHovered
                      ? "border-blue-300 bg-blue-50/20 shadow-sm"
                      : "border-slate-100 bg-slate-50/50 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-700 tabular-nums">
                        {c.rank}
                      </span>
                      <span className="text-sm font-bold text-slate-900 break-keep">
                        {c.name}
                      </span>
                      <span className="text-xs text-slate-400 tabular-nums">
                        (총 {c.totalCount.toLocaleString()}표)
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                      <span className="text-blue-600">
                        {agreePercent}% ({c.agreeCount.toLocaleString()})
                      </span>
                      <span className="text-slate-300">/</span>
                      <span className="text-red-600">
                        {disagreePercent}% ({c.disagreeCount.toLocaleString()})
                      </span>
                    </div>
                  </div>

                  {/* Dual Bar */}
                  <div className="space-y-1">
                    {/* Volume Bar Scale */}
                    <div className="h-4 w-full rounded-full bg-slate-200/80 p-0.5 flex overflow-hidden">
                      <div
                        className="h-full rounded-l-full bg-blue-600 transition-all duration-500"
                        style={{ width: `${(c.agreeCount / maxCategoryVotes) * 100}%` }}
                        title={`찬성 ${c.agreeCount}표`}
                      />
                      <div
                        className="h-full rounded-r-full bg-red-600 transition-all duration-500"
                        style={{ width: `${(c.disagreeCount / maxCategoryVotes) * 100}%` }}
                        title={`반대 ${c.disagreeCount}표`}
                      />
                    </div>

                    <div className="flex justify-between text-[10px] text-slate-400 px-0.5 tabular-nums">
                      <span>상대 참여율: {Math.round(volumeRatio)}%</span>
                      <span>게시글 {c.postCount}개</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Category Participation Donut Chart (5 cols) */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-2xl bg-slate-50/70 p-6 border border-slate-100">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 self-start">
            카테고리별 참여 점유율
          </h3>

          <div className="relative flex items-center justify-center">
            {/* SVG Donut */}
            <svg
              className="h-48 w-48 -rotate-90 transform"
              viewBox="0 0 160 160"
            >
              {/* Background ring */}
              <circle
                cx="80"
                cy="80"
                r={radius}
                className="stroke-slate-200"
                strokeWidth="16"
                fill="transparent"
              />

              {/* Segments */}
              {donutSegments.map((seg) => (
                <circle
                  key={seg.slug}
                  cx="80"
                  cy="80"
                  r={radius}
                  stroke={seg.meta.color}
                  strokeWidth={activeSlug === seg.slug ? "20" : "16"}
                  strokeDasharray={seg.strokeDasharray}
                  strokeDashoffset={seg.strokeDashoffset}
                  strokeLinecap="round"
                  fill="transparent"
                  onMouseEnter={() => setActiveSlug(seg.slug)}
                  onMouseLeave={() => setActiveSlug(null)}
                  className="transition-all duration-300 cursor-pointer"
                />
              ))}
            </svg>

            {/* Center Label */}
            <div className="pointer-events-none absolute flex flex-col items-center justify-center text-center">
              <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight tabular-nums">
                {totalAllVotes.toLocaleString()}
              </span>
              <span className="text-[11px] font-semibold text-slate-500 break-keep">
                총 투표 참여
              </span>
            </div>
          </div>

          {/* Donut Legend */}
          <div className="mt-6 grid grid-cols-2 gap-2.5 w-full">
            {donutSegments.map((seg) => {
              const isHovered = activeSlug === seg.slug;
              return (
                <div
                  key={seg.slug}
                  onMouseEnter={() => setActiveSlug(seg.slug)}
                  onMouseLeave={() => setActiveSlug(null)}
                  className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 transition-all cursor-pointer ${
                    isHovered
                      ? "bg-white shadow-sm ring-1 ring-slate-200 scale-102"
                      : "hover:bg-white/80"
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.meta.color }}
                    />
                    <span className="text-xs font-bold text-slate-700 truncate break-keep">
                      {seg.name}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-900 ml-1 tabular-nums">
                    {seg.percent}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
