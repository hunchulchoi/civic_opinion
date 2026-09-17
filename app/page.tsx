import Image from "next/image";
import Link from "next/link";
import { query } from "@/server/db";
import {
  categoryScoreboard,
  isValidAgeBand,
} from "@/features/aggregation/queries";
import { AGE_BANDS } from "@/server/validation/profile";
import { ScoreboardCharts } from "@/components/ScoreboardCharts";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { InView } from "@/components/InView";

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
    <>
      {/* Full-bleed Hero */}
      <section className="relative overflow-hidden bg-[#0a1116] text-white min-h-[min(72dvh,640px)] flex items-end">
        <div className="absolute inset-0 z-0" aria-hidden="true">
          <Image
            src="/hero/plaza.jpg"
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover object-[72%_center]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0a1116] via-[#0a1116]/78 to-[#0a1116]/28" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0a1116] via-[#0a1116]/40 to-black/15" />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pb-14 pt-24 sm:pb-20 sm:pt-28">
          <div className="max-w-2xl">
            <p className="hero-rise inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 backdrop-blur-md border border-white/10 mb-5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              실시간 집계 중
            </p>

            <h1
              className="hero-rise text-4xl md:text-6xl font-black tracking-tight leading-[1.12] text-white break-keep"
              style={{ animationDelay: "120ms" }}
            >
              시민이 결정하는
              <br className="hidden sm:block" /> 공공 의제 스코어보드
            </h1>
            <p
              className="hero-rise mt-5 text-base sm:text-lg text-white/70 leading-relaxed max-w-xl break-keep"
              style={{ animationDelay: "240ms" }}
            >
              카카오 1인 1계정으로 확인된 표만 집계합니다. 세대별 찬반 흐름을 바로 확인하세요.
            </p>

            <div
              className="hero-rise mt-8 flex flex-wrap items-center gap-3"
              style={{ animationDelay: "360ms" }}
            >
              <a
                href="/api/auth/kakao/start"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FEE500] px-8 py-4 text-lg font-bold text-[#191919] shadow-[0_18px_48px_-20px_rgba(15,118,110,0.28)] hover:brightness-95 hover:scale-[1.02] active:scale-[0.98] spring"
              >
                카카오로 참여하기
              </a>
              <a
                href="#scoreboard"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-6 py-4 text-base font-semibold text-white hover:bg-white/10 active:scale-[0.98] spring"
              >
                집계 살펴보기
              </a>
            </div>
          </div>
        </div>
      </section>

      <div
        id="scoreboard"
        className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-16 md:py-24 space-y-16 md:space-y-24"
      >
        {/* Metrics strip */}
        <section
          aria-label="집계 요약"
          className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 -mt-8 md:-mt-12 relative z-20"
        >
          <div className="rounded-2xl border border-line/80 bg-white/95 p-5 shadow-[0_12px_40px_-16px_rgba(18,28,35,0.18)]">
            <p className="text-xs font-semibold text-muted">총 참여표</p>
            <p className="mt-1 text-2xl sm:text-3xl font-black text-civic-600 tabular-nums tracking-tight">
              <AnimatedNumber value={totalAllVotes} />
            </p>
          </div>
          <div className="rounded-2xl border border-line/80 bg-white/95 p-5 shadow-[0_12px_40px_-16px_rgba(18,28,35,0.18)]">
            <p className="text-xs font-semibold text-muted">등록 의제</p>
            <p className="mt-1 text-2xl sm:text-3xl font-black text-foreground tabular-nums tracking-tight">
              <AnimatedNumber value={totalAllPosts} />
            </p>
          </div>
          <div className="rounded-2xl border border-line/80 bg-white/95 p-5 shadow-[0_12px_40px_-16px_rgba(18,28,35,0.18)]">
            <p className="text-xs font-semibold text-muted">카테고리</p>
            <p className="mt-1 text-2xl sm:text-3xl font-black text-foreground tabular-nums tracking-tight">
              <AnimatedNumber value={sb.categories.length} />
            </p>
          </div>
          <div className="rounded-2xl border border-line/80 bg-white/95 p-5 shadow-[0_12px_40px_-16px_rgba(18,28,35,0.18)] col-span-2 md:col-span-1">
            <p className="text-xs font-semibold text-muted">기준시각</p>
            <p className="mt-1 text-sm sm:text-base font-semibold text-foreground tabular-nums leading-snug">
              {new Date(sb.countedAt).toLocaleString("ko-KR")}
            </p>
          </div>
        </section>

        {/* Age filter */}
        <section aria-labelledby="filter-heading">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-6">
            <div className="max-w-md">
              <h2
                id="filter-heading"
                className="text-2xl md:text-3xl font-extrabold text-foreground tracking-tight flex items-center gap-2 break-keep"
              >
                <svg className="h-7 w-7 text-civic" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                </svg>
                연령대별 여론
              </h2>
              <p className="mt-2 text-sm text-muted leading-relaxed">
                세대 구간을 고르면 해당 응답자 표만 다시 집계합니다.
              </p>
            </div>
            <span className="text-sm font-medium text-muted lg:text-right break-keep">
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

        <ScoreboardCharts categories={sb.categories} ageBand={ageBand} />

        {/* Leaderboard */}
        <section aria-label="카테고리 순위 목록" className="space-y-6">
          <div className="max-w-lg">
            <h2 className="text-2xl md:text-3xl font-extrabold text-foreground tracking-tight break-keep">
              카테고리 순위
            </h2>
            <p className="mt-2 text-sm text-muted leading-relaxed">
              참여표 기준 상위 분야입니다. 카드를 누르면 의견 목록으로 이동합니다.
            </p>
          </div>

          <InView>
            <ol className="space-y-5">
            {sb.categories.map((c, index) => {
              const agreePercent =
                c.totalCount > 0 ? Math.round((c.agreeCount / c.totalCount) * 100) : 50;
              const disagreePercent = c.totalCount > 0 ? 100 - agreePercent : 50;

              return (
                <li
                  key={c.slug}
                  className={`group relative overflow-hidden rounded-2xl border border-line/80 bg-white p-5 sm:p-7 shadow-[0_12px_40px_-16px_rgba(18,28,35,0.18)] hover:shadow-[0_18px_48px_-20px_rgba(15,118,110,0.28)] hover:border-civic/25 hover:-translate-y-0.5 spring ${
                    index === 1 ? "sm:ml-6 lg:ml-12" : ""
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-4 min-w-0">
                      <div
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-black text-lg tabular-nums spring group-hover:scale-105 ${
                          c.rank === 1
                            ? "bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-md shadow-amber-500/25"
                            : c.rank === 2
                              ? "bg-gradient-to-br from-slate-400 to-slate-600 text-white"
                              : c.rank === 3
                                ? "bg-gradient-to-br from-amber-700 to-amber-900 text-white"
                                : "bg-line/70 text-foreground"
                        }`}
                        aria-label={`순위 ${c.rank}`}
                      >
                        {c.rank}
                      </div>

                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/posts?category=${c.slug}`}
                          className="font-bold text-xl text-foreground group-hover:text-civic spring inline-flex items-center gap-1.5 break-keep"
                        >
                          {c.name}
                          <svg
                            className="h-4 w-4 text-muted group-hover:translate-x-1 group-hover:text-civic spring"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                          </svg>
                        </Link>
                        <p className="text-sm text-muted mt-1 tabular-nums break-keep">
                          게시글 {c.postCount}개 · 참여{" "}
                          <AnimatedNumber value={c.totalCount} />표
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center text-xs sm:text-sm tabular-nums">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 font-bold text-blue-700 border border-blue-100">
                        찬성 <AnimatedNumber value={c.agreeCount} />
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 font-bold text-red-700 border border-red-100">
                        반대 <AnimatedNumber value={c.disagreeCount} />
                      </span>
                    </div>
                  </div>

                  {c.totalCount > 0 ? (
                    <div className="mt-5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                        <span className="text-blue-700">찬성 {agreePercent}%</span>
                        <span className="text-red-700">반대 {disagreePercent}%</span>
                      </div>
                      <div className="h-3 w-full overflow-hidden rounded-lg bg-line/60 p-0.5 flex gap-1">
                        <div
                          className="bar-grow h-full rounded-md bg-[#2563eb] transition-all duration-500"
                          style={{
                            width: `${agreePercent}%`,
                            animationDelay: `${index * 100}ms`,
                          }}
                        />
                        <div
                          className="bar-grow h-full rounded-md bg-[#dc2626] transition-all duration-500"
                          style={{
                            width: `${disagreePercent}%`,
                            animationDelay: `${index * 100}ms`,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl bg-background py-2.5 text-center text-xs text-muted break-keep">
                      아직 집계된 투표가 없습니다. 첫 의견에 투표해 보세요.
                    </div>
                  )}
                </li>
              );
            })}
            </ol>
          </InView>
        </section>

        {/* CTA band */}
        <section className="relative overflow-hidden rounded-3xl bg-civic-700 text-white px-6 py-12 sm:px-12 sm:py-16 shadow-[0_18px_48px_-20px_rgba(15,118,110,0.28)]">
          <div className="absolute -right-10 -top-10 h-56 w-56 rounded-full bg-white/10 blur-3xl pointer-events-none" />
          <div className="relative z-10 max-w-xl">
            <h2 className="text-3xl md:text-4xl font-black tracking-tight break-keep">
              의견 하나면 집계에 반영됩니다
            </h2>
            <p className="mt-3 text-white/80 leading-relaxed break-keep">
              카카오 로그인 후 관심 의제에 찬반을 남기면, 스코어보드에 즉시 반영됩니다.
            </p>
            <Link
              href="/posts/new"
              className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-8 py-4 text-lg font-bold text-civic-700 hover:scale-[1.02] active:scale-[0.98] spring"
            >
              의견 쓰기
            </Link>
          </div>
        </section>
      </div>
    </>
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
      className={`rounded-xl px-4 py-2 text-sm font-semibold spring active:scale-[0.98] ${
        active
          ? "bg-[#121c23] text-white shadow-[0_12px_40px_-16px_rgba(18,28,35,0.18)] ring-2 ring-[#121c23]/10"
          : "bg-white text-muted hover:bg-line/50 hover:text-foreground hover:scale-[1.02] border border-line"
      }`}
    >
      {label}
    </Link>
  );
}
