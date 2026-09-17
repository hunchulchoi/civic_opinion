import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Geist, Geist_Mono } from "next/font/google";
import { getSessionUserFromCookies } from "@/features/auth/session";
import { SearchCombobox } from "@/components/SearchCombobox";
import { getLatestManifestDay } from "@/features/aggregation/latest";
import { query } from "@/server/db";
import { INVIEW_BOOTSTRAP_SRC } from "@/lib/inviewBootstrap";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "시민의견 — 카카오 계정당 1표 찬반 플랫폼",
  description: "투명하고 조작 없는 시민 여론 수렴 및 카테고리별 실시간 스코어보드",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const manifestDay = await getLatestManifestDay({ query }).catch(() => null);
  let user = null;
  try {
    user = await getSessionUserFromCookies();
  } catch {
    /* fallback to guest if db not reachable */
  }

  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-dvh flex flex-col text-foreground selection:bg-civic-100 selection:text-civic-700">
        {/* React 하이드레이션 없이도 뷰포트 진입 시 data-inview 설정 */}
        <script src={INVIEW_BOOTSTRAP_SRC} defer />
        <header className="sticky top-0 z-40 border-b border-line/80 bg-white/90 backdrop-blur-sm">
          <nav
            aria-label="주요 메뉴"
            className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 py-3.5"
          >
            <div className="flex items-center gap-6 sm:gap-10">
              <Link href="/" className="flex items-center gap-2.5 group">
                <Image
                  src="/brand/symbol.svg"
                  alt=""
                  width={36}
                  height={36}
                  className="shrink-0 rounded-xl shadow-sm shadow-civic/20 spring group-hover:scale-105"
                />
                <div className="flex flex-col">
                  <span className="font-extrabold tracking-tight text-lg leading-tight text-foreground group-hover:text-civic spring">
                    시민의견
                  </span>
                  <span className="font-display text-[10px] font-semibold text-foreground/60 tracking-[0.18em] uppercase">
                    Civic Opinion
                  </span>
                </div>
              </Link>

              <div className="hidden sm:flex items-center gap-1">
                <Link
                  href="/"
                  className="rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-line/60 hover:text-foreground spring"
                >
                  스코어보드
                </Link>
                <Link
                  href="/posts"
                  className="rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-line/60 hover:text-foreground spring"
                >
                  의견 목록
                </Link>
                <Link
                  href="/posts/new"
                  className="rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-line/60 hover:text-foreground spring"
                >
                  의견 쓰기
                </Link>
                <form action="/posts" method="get" role="search" className="hidden md:block">
                  <SearchCombobox
                    placeholder="의견 검색"
                    className="w-52 lg:w-72"
                    inputClassName="w-full rounded-lg border border-line bg-background/60 px-4 py-2 text-sm text-foreground placeholder:text-muted focus:border-civic-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-civic-100 transition-all"
                  />
                </form>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/posts/new"
                className="sm:hidden flex items-center justify-center rounded-lg bg-line/50 p-2 text-foreground hover:bg-line"
                title="의견 쓰기"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </Link>

              {user ? (
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200/60">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    로그인 중
                  </span>
                  <form action="/api/auth/logout" method="POST">
                    <button
                      type="submit"
                      className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-background hover:text-foreground spring"
                    >
                      로그아웃
                    </button>
                  </form>
                </div>
              ) : (
                <a
                  href="/api/auth/kakao/start"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#FEE500] px-4 py-2 text-sm font-semibold text-[#191919] shadow-sm hover:brightness-95 hover:scale-[1.02] active:scale-[0.98] spring"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 3C6.477 3 2 6.477 2 10.77c0 2.76 1.83 5.18 4.606 6.556l-.94 3.493a.5.5 0 00.73.543l4.137-2.736c.477.054.966.084 1.467.084 5.523 0 10-3.477 10-7.77C22 6.477 17.523 3 12 3z" />
                  </svg>
                  <span>카카오 로그인</span>
                </a>
              )}
            </div>
          </nav>
        </header>

        <main className="w-full flex-1">{children}</main>

        <footer className="mt-auto border-t border-line bg-white py-10 text-muted">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
            <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-left">
              <span className="font-semibold text-foreground">시민의견</span>
              <span className="hidden sm:inline text-line">|</span>
              <span>1인 1표 공공 의제 투표 검증</span>
            </div>
            <div className="flex items-center gap-4">
              {manifestDay ? (
                <a
                  href={`/api/manifests/verify?day=${manifestDay}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-civic spring underline underline-offset-2"
                >
                  일별 무결성 증명
                </a>
              ) : (
                <span title="생성된 일별 무결성 증명이 없습니다.">일별 무결성 증명 준비 중</span>
              )}
              <span className="text-line">·</span>
              <span className="font-display tracking-wide">MVP v0.1</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
