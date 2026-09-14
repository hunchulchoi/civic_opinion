import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "시민의견",
  description: "카카오 계정당 1표, 시민 의견 찬반 플랫폼",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <header className="border-b border-line bg-white">
          <nav
            aria-label="주요 메뉴"
            className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3"
          >
            <Link href="/" className="font-bold text-lg">
              시민의견
            </Link>
            <Link href="/" className="text-sm hover:underline">
              스코어보드
            </Link>
            <Link href="/posts" className="text-sm hover:underline">
              의견 목록
            </Link>
            <Link href="/posts/new" className="text-sm hover:underline">
              의견 쓰기
            </Link>
            <a
              href="/api/auth/kakao/start"
              className="ml-auto rounded-md bg-accent px-3 py-1.5 text-sm text-white"
            >
              카카오 로그인
            </a>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
          {children}
        </main>
        <footer className="border-t border-line py-4 text-center text-xs text-muted">
          MVP — 카카오 계정당 게시글 1표
        </footer>
      </body>
    </html>
  );
}
