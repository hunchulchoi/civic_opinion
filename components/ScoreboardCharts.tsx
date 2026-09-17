"use client";

import { useEffect, useState } from "react";
import { AnimatedNumber } from "@/components/AnimatedNumber";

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
    color: "#14b8a6",
    bg: "bg-teal-50",
    text: "text-teal-700",
    stroke: "stroke-teal-500",
  },
  realestate: {
    color: "#d97706",
    bg: "bg-amber-50",
    text: "text-amber-800",
    stroke: "stroke-amber-500",
  },
  election: {
    color: "#64748b",
    bg: "bg-slate-50",
    text: "text-slate-700",
    stroke: "stroke-slate-400",
  },
  local: {
    color: "#67e8f9",
    bg: "bg-cyan-50",
    text: "text-cyan-800",
    stroke: "stroke-cyan-400",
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
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMounted(true);
      return;
    }
    const t = setTimeout(() => setMounted(true), 50);
    return () => clearTimeout(t);
  }, []);

  const totalAllVotes = categories.reduce((sum, c) => sum + c.totalCount, 0);
  const maxCategoryVotes = Math.max(...categories.map((c) => c.totalCount), 1);

  const radius = 68;
  const circumference = 2 * Math.PI * radius;

  const donutSegments = computeDonutSegments(categories, totalAllVotes, circumference);

  return (
    <section aria-label="스코어보드 시각화 차트" className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-lg">
          <h2 className="text-2xl md:text-3xl font-extrabold text-foreground tracking-tight flex items-center gap-2">
            <svg
              className="h-7 w-7 text-civic"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
              />
            </svg>
            실시간 여론 분석
          </h2>
          <p className="mt-2 text-sm text-muted leading-relaxed">
            {ageBand
              ? `${ageBand} 유권자의 카테고리별 찬반 동향 및 참여 비중`
              : "분야별 찬반 비중과 카테고리 참여 점유율을 한눈에 봅니다."}
          </p>
        </div>
        <div className="inline-flex items-center gap-4 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5 text-[#1d4ed8]">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#2563eb]" />
            찬성
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#b91c1c]">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#dc2626]" />
            반대
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        <div className="lg:col-span-7 space-y-3">
          <h3 className="font-display text-xs font-bold text-muted uppercase tracking-[0.14em]">
            분야별 찬성 vs 반대
          </h3>

          <div className="space-y-3">
            {categories.map((c, index) => {
              const agreePercent =
                c.totalCount > 0
                  ? Math.round((c.agreeCount / c.totalCount) * 100)
                  : 50;
              const disagreePercent =
                c.totalCount > 0 ? 100 - agreePercent : 50;
              const volumeRatio = (c.totalCount / maxCategoryVotes) * 100;
              const isHovered = activeSlug === c.slug;

              return (
                <article
                  key={c.slug}
                  onMouseEnter={() => setActiveSlug(c.slug)}
                  onMouseLeave={() => setActiveSlug(null)}
                  className={`rounded-2xl border bg-white p-4 sm:p-5 spring ${
                    index === 1 ? "lg:translate-x-4" : ""
                  } ${
                    isHovered
                      ? "border-civic/40 shadow-[0_12px_40px_-16px_rgba(18,28,35,0.18)]"
                      : "border-line/80 hover:border-civic/30"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2 gap-3 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-line/70 text-[11px] font-bold text-foreground tabular-nums">
                        {c.rank}
                      </span>
                      <span className="text-sm font-bold text-foreground break-keep">
                        {c.name}
                      </span>
                      <span className="text-xs text-muted tabular-nums">
                        (<AnimatedNumber value={c.totalCount} />표)
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                      <span className="text-[#2563eb]">{agreePercent}%</span>
                      <span className="text-line">/</span>
                      <span className="text-[#dc2626]">{disagreePercent}%</span>
                    </div>
                  </div>

                  <div className="h-3.5 w-full rounded-lg bg-line/60 p-0.5 flex overflow-hidden">
                    <div
                      className="bar-grow h-full rounded-l-md bg-[#2563eb] transition-all duration-500"
                      style={{
                        width: `${(c.agreeCount / maxCategoryVotes) * 100}%`,
                        animationDelay: `${index * 120}ms`,
                      }}
                      title={`찬성 ${c.agreeCount}표`}
                    />
                    <div
                      className="bar-grow h-full rounded-r-md bg-[#dc2626] transition-all duration-500"
                      style={{
                        width: `${(c.disagreeCount / maxCategoryVotes) * 100}%`,
                        animationDelay: `${index * 120}ms`,
                      }}
                      title={`반대 ${c.disagreeCount}표`}
                    />
                  </div>

                  <div className="mt-1.5 flex justify-between text-[10px] text-muted tabular-nums">
                    <span>상대 참여율 {Math.round(volumeRatio)}%</span>
                    <span>게시글 {c.postCount}개</span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col rounded-3xl bg-[#0a1116] text-white p-6 sm:p-8 shadow-[0_12px_40px_-16px_rgba(18,28,35,0.18)] lg:-mt-6 lg:mb-6 relative overflow-hidden">
          <div className="absolute -left-16 top-10 h-40 w-40 rounded-full bg-civic/25 blur-3xl pointer-events-none" />
          <h3 className="relative font-display text-xs font-bold text-white/50 uppercase tracking-[0.14em] mb-5">
            카테고리 참여 점유율
          </h3>

          <div className="relative flex items-center justify-center flex-1">
            <svg
              className="h-52 w-52 -rotate-90 transform"
              viewBox="0 0 160 160"
              aria-hidden="true"
            >
              <circle
                cx="80"
                cy="80"
                r={radius}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="16"
                fill="transparent"
              />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.slug}
                  cx="80"
                  cy="80"
                  r={radius}
                  stroke={seg.meta.color}
                  strokeWidth={activeSlug === seg.slug ? "20" : "16"}
                  strokeDasharray={
                    mounted ? seg.strokeDasharray : `0 ${circumference}`
                  }
                  strokeDashoffset={seg.strokeDashoffset}
                  strokeLinecap="round"
                  fill="transparent"
                  onMouseEnter={() => setActiveSlug(seg.slug)}
                  onMouseLeave={() => setActiveSlug(null)}
                  className="cursor-pointer"
                  style={{
                    transition:
                      "stroke-dasharray 1s cubic-bezier(0.16,1,0.3,1), stroke-width 0.3s",
                  }}
                />
              ))}
            </svg>

            <div className="pointer-events-none absolute flex flex-col items-center justify-center text-center">
              <span className="text-3xl font-black tracking-tight tabular-nums">
                <AnimatedNumber value={totalAllVotes} />
              </span>
              <span className="text-[11px] font-semibold text-white/55 break-keep">
                총 투표 참여
              </span>
            </div>
          </div>

          <div className="relative mt-6 grid grid-cols-2 gap-2 w-full">
            {donutSegments.map((seg) => {
              const isHovered = activeSlug === seg.slug;
              return (
                <div
                  key={seg.slug}
                  onMouseEnter={() => setActiveSlug(seg.slug)}
                  onMouseLeave={() => setActiveSlug(null)}
                  className={`flex items-center justify-between rounded-xl px-2.5 py-2 border transition-all cursor-pointer ${
                    isHovered
                      ? "bg-white/15 border-white/20"
                      : "bg-white/8 border-white/10"
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: seg.meta.color }}
                    />
                    <span className="text-xs font-bold text-white/90 truncate break-keep">
                      {seg.name}
                    </span>
                  </div>
                  <span className="text-xs font-bold tabular-nums">{seg.percent}%</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
