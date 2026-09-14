import Link from "next/link";
import { query } from "@/server/db";
import {
  categoryScoreboard,
  isValidAgeBand,
} from "@/features/aggregation/queries";
import { AGE_BANDS } from "@/server/validation/profile";
import { ScoreboardCharts } from "@/components/ScoreboardCharts";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rawBand = typeof sp.ageBand === "string" ? sp.ageBand : null;
  const ageBand = rawBand && isValidAgeBand(rawBand) ? rawBand : null;
  const sb = await categoryScoreboard({ query }, { ageBand });

  const totalAllVotes = sb.categories.reduce((sum, c) => sum + c.totalCount, 0);
  const totalAllPosts = sb.categories.reduce((sum, c) => sum + c.postCount, 0);

  return (
    <div className="space-y-8">
      {/* Hero Banner Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-950 p-6 sm:p-10 text-white shadow-xl shadow-indigo-950/10">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-blue-200 backdrop-blur-md border border-white/10 mb-4">
            <span className="flex h-2 w-2 rounded-full bg-blue-400 animate-ping" />
            실시간 시민 여론 플랫폼
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-tight">
            카테고리 스코어보드
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
            카카오 1계정당 1표 원칙으로 조작 없는 시민 여론을 투명하게 수렴합니다.
            연령대별 필터를 통해 세대별 찬반 시각을 확인해 보세요.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-300">
            <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2 backdrop-blur-sm border border-white/5">
              <span className="text-blue-300 font-bold text-base">{totalAllVotes.toLocaleString()}</span>
              <span className="text-slate-400">총 참여표</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2 backdrop-blur-sm border border-white/5">
              <span className="text-indigo-300 font-bold text-base">{totalAllPosts.toLocaleString()}</span>
              <span className="text-slate-400">등록된 의제</span>
            </div>
            <p className="text-xs text-slate-400 ml-auto self-center">
              기준시각 {new Date(sb.countedAt).toLocaleString("ko-KR")}
            </p>
          </div>
        </div>

        {/* Decorative background glow */}
        <div className="absolute -right-16 -bottom-16 h-64 w-64 rounded-full bg-blue-500/20 blur-3xl pointer-events-none" />
        <div className="absolute right-32 -top-16 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
      </section>

      {/* Age Band Filter Bar */}
      <section aria-labelledby="filter-heading" className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <h2 id="filter-heading" className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <svg className="h-4 w-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
            </svg>
            연령대별 여론 필터
          </h2>
          <span className="text-xs text-slate-500">
            {ageBand ? `${ageBand} 응답자 표만 집계 중` : "전체 연령대 통합 집계"}
          </span>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="연령대 필터">
          <FilterChip href="/" active={!ageBand} label="전체" />
          {AGE_BANDS.map((b) => (
            <FilterChip
              key={b}
              href={`/?ageBand=${encodeURIComponent(b)}`}
              active={ageBand === b}
              label={b}
            />
          ))}
        </div>
      </section>

      {/* Visual Analytics Charts */}
      <ScoreboardCharts categories={sb.categories} ageBand={ageBand} />

      {/* Leaderboard Category Cards */}
      <section aria-label="카테고리 순위 목록">
        <ol className="space-y-4">
          {sb.categories.map((c) => {
            const agreePercent = c.totalCount > 0 ? Math.round((c.agreeCount / c.totalCount) * 100) : 50;
            const disagreePercent = c.totalCount > 0 ? 100 - agreePercent : 50;

            return (
              <li
                key={c.slug}
                className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm hover:shadow-md hover:border-blue-300 transition-all"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start sm:items-center gap-4 min-w-0">
                    {/* Rank Badge */}
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl font-black text-lg transition-transform group-hover:scale-105 ${
                        c.rank === 1
                          ? "bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-md shadow-amber-500/20"
                          : c.rank === 2
                          ? "bg-gradient-to-br from-slate-300 to-slate-500 text-white shadow-sm"
                          : c.rank === 3
                          ? "bg-gradient-to-br from-amber-700 to-amber-900 text-white shadow-sm"
                          : "bg-slate-100 text-slate-600"
                      }`}
                      aria-label={`순위 ${c.rank}`}
                    >
                      {c.rank}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2.5">
                        <Link
                          href={`/posts?category=${c.slug}`}
                          className="font-bold text-lg text-slate-900 group-hover:text-blue-600 transition-colors inline-flex items-center gap-1.5"
                        >
                          {c.name}
                          <svg className="h-4 w-4 text-slate-400 group-hover:translate-x-1 group-hover:text-blue-600 transition-all" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                          </svg>
                        </Link>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-500 mt-1">
                        게시글 {c.postCount}개 · 참여 {c.totalCount}표
                      </p>
                    </div>
                  </div>

                  {/* Summary Metric Pills */}
                  <div className="flex items-center gap-3 self-end sm:self-center text-xs sm:text-sm">
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-1.5 font-bold text-blue-700 border border-blue-100">
                      <span className="h-2 w-2 rounded-full bg-blue-600" />
                      찬성 {c.agreeCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-1.5 font-bold text-red-700 border border-red-100">
                      <span className="h-2 w-2 rounded-full bg-red-600" />
                      반대 {c.disagreeCount}
                    </span>
                  </div>
                </div>

                {/* Visual Ratio Progress Bar */}
                {c.totalCount > 0 ? (
                  <div className="mt-5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-blue-700">
                        찬성 {agreePercent}% ({c.agreeCount}표)
                      </span>
                      <span className="text-red-700">
                        반대 {disagreePercent}% ({c.disagreeCount}표)
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 p-0.5 flex gap-1">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all duration-500 shadow-sm"
                        style={{ width: `${agreePercent}%` }}
                      />
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-red-500 to-red-600 transition-all duration-500 shadow-sm"
                        style={{ width: `${disagreePercent}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl bg-slate-50 py-2.5 text-center text-xs text-slate-400">
                    아직 집계된 투표가 없습니다. 첫 의견에 투표해 보세요.
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

function FilterChip({
  href,
  active,
  label,
}: {
  href: string;
  active: boolean;
  label: string;
}) {
  return (
    <Link
      href={href}
      aria-pressed={active}
      className={`rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold transition-all ${
        active
          ? "bg-slate-900 text-white shadow-sm ring-2 ring-slate-900/10 scale-102"
          : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900 border border-slate-200/60"
      }`}
    >
      {label}
    </Link>
  );
}
