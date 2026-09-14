import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { getSessionUserFromCookies } from "@/features/auth/session";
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
      <body className="min-h-full flex flex-col bg-slate-50/50 text-slate-900 selection:bg-blue-100 selection:text-blue-900">
        <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md transition-all">
          <nav
            aria-label="주요 메뉴"
            className="mx-auto flex max-w-5xl items-center justify-between px-4 sm:px-6 py-3.5"
          >
            <div className="flex items-center gap-6 sm:gap-8">
              <Link href="/" className="flex items-center gap-2.5 group">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-500/20 transition-transform group-hover:scale-105">
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </div>
                <div className="flex flex-col">
                  <span className="font-extrabold tracking-tight text-lg leading-tight text-slate-900 group-hover:text-blue-600 transition-colors">
                    시민의견
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400 tracking-wider">
                    CIVIC OPINION
                  </span>
                </div>
              </Link>

              <div className="hidden sm:flex items-center gap-1">
                <Link
                  href="/"
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                >
                  스코어보드
                </Link>
                <Link
                  href="/posts"
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                >
                  의견 목록
                </Link>
                <Link
                  href="/posts/new"
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                >
                  의견 쓰기
                </Link>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/posts/new"
                className="sm:hidden flex items-center justify-center rounded-lg bg-slate-100 p-2 text-slate-700 hover:bg-slate-200"
                title="의견 쓰기"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </Link>

              {user ? (
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200/60">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    로그인 중
                  </span>
                  <form action="/api/auth/logout" method="POST">
                    <button
                      type="submit"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    >
                      로그아웃
                    </button>
                  </form>
                </div>
              ) : (
                <a
                  href="/api/auth/kakao/start"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#FEE500] px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-[#191919] shadow-sm hover:brightness-95 active:scale-95 transition-all"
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

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 py-8">
          {children}
        </main>

        <footer className="mt-auto border-t border-slate-200 bg-white py-8 text-slate-500">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
            <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-left">
              <span className="font-semibold text-slate-700">시민의견 플랫폼</span>
              <span className="hidden sm:inline text-slate-300">|</span>
              <span>1인 1표 공공 의제 투표 검증 시스템</span>
            </div>
            <div className="flex items-center gap-4 text-slate-500">
              <a
                href="/api/manifests/verify"
                target="_blank"
                rel="noreferrer"
                className="hover:text-blue-600 transition-colors underline"
              >
                일별 무결성 증명 (Manifest)
              </a>
              <span className="text-slate-300">·</span>
              <span>MVP v0.1</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
