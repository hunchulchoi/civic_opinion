import Link from "next/link";
import { getSessionUserFromCookies } from "@/features/auth/session";
import { getSessionState } from "@/features/auth/sessionState";
import { query } from "@/server/db";
import { listCategories } from "@/features/posts/queries";
import { NewPostForm } from "./NewPostForm";

export const dynamic = "force-dynamic";

export default async function NewPostPage() {
  const session = await getSessionState(getSessionUserFromCookies);

  if (session.kind !== "user") {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 lg:px-8">
        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 text-center shadow-sm sm:p-10">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {session.kind === "guest" ? "로그인이 필요한 기능입니다." : "서비스 상태를 확인할 수 없습니다."}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-500">
            {session.kind === "guest"
              ? "의견을 작성하려면 카카오 로그인으로 본인 확인을 완료해 주세요. 로그인 후 이 화면으로 돌아옵니다."
              : "잠시 후 다시 시도해 주세요. 로그인 정보를 확인하지 못해 의견 작성 화면을 열 수 없습니다."}
          </p>
          {session.kind === "guest" ? (
            <a
              href="/api/auth/kakao/start?returnTo=/posts/new"
              className="mt-6 inline-flex items-center rounded-xl bg-[#FEE500] px-5 py-3 text-sm font-bold text-[#191919] hover:brightness-95"
            >
              카카오 로그인
            </a>
          ) : null}
        </section>
      </div>
    );
  }

  const categories = await listCategories({ query });

  return (
    <div className="mx-auto w-full max-w-2xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Breadcrumb */}
      <nav aria-label="경로" className="flex items-center gap-2 text-xs font-semibold text-slate-400">
        <Link href="/" className="hover:text-slate-600 transition-colors">
          스코어보드
        </Link>
        <span>›</span>
        <Link href="/posts" className="hover:text-slate-600 transition-colors">
          의견 목록
        </Link>
        <span>›</span>
        <span className="text-slate-700">의견 쓰기</span>
      </nav>

      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-10 shadow-sm space-y-6">
        <div className="border-b border-slate-100 pb-5">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            새 공공 의견 작성
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-slate-500 leading-relaxed">
            시민 모두가 참여할 수 있는 건강한 정책 토론 주제를 제안해 주세요.
            욕설 및 비방글은 운영 정책에 따라 제재될 수 있습니다.
          </p>
        </div>

        <NewPostForm categories={categories} />
      </div>
    </div>
  );
}
