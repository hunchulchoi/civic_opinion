import { notFound } from "next/navigation";
import Link from "next/link";
import { query } from "@/server/db";
import { getPost } from "@/features/posts/queries";
import { getSessionUserFromCookies } from "@/features/auth/session";
import { getSessionState } from "@/features/auth/sessionState";
import { VoteButtons } from "./VoteButtons";

export const dynamic = "force-dynamic";

const CATEGORY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  election: { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" },
  realestate: { bg: "bg-amber-50", text: "text-amber-800", border: "border-amber-200" },
  welfare: { bg: "bg-emerald-50", text: "text-emerald-800", border: "border-emerald-200" },
  local: { bg: "bg-cyan-50", text: "text-cyan-800", border: "border-cyan-200" },
};

export default async function PostPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  const post = await getPost({ query }, postId).catch(() => null);
  if (!post) notFound();
  const session = await getSessionState(getSessionUserFromCookies);

  const catColor = CATEGORY_COLORS[post.category.slug] ?? {
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-200",
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Breadcrumb */}
      <nav aria-label="경로" className="flex items-center gap-2 text-xs font-semibold text-slate-400">
        <Link href="/" className="hover:text-slate-600 transition-colors">
          스코어보드
        </Link>
        <span>›</span>
        <Link
          href={`/posts?category=${post.category.slug}`}
          className="hover:text-slate-600 transition-colors"
        >
          {post.category.name}
        </Link>
        <span>›</span>
        <span className="text-slate-700">의견 상세</span>
      </nav>

      <article className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-10 shadow-sm space-y-6">
        {/* Post Metadata Header */}
        <div className="space-y-3 border-b border-slate-100 pb-6">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-bold border ${catColor.bg} ${catColor.text} ${catColor.border}`}
            >
              {post.category.name}
            </span>
            {post.ageBand ? (
              <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                작성자 {post.ageBand}
              </span>
            ) : null}
            <span className="text-xs text-slate-400 ml-auto">
              등록일 {new Date(post.createdAt).toLocaleDateString("ko-KR")}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 leading-tight">
            {post.title}
          </h1>
        </div>

        {/* Post Body Text */}
        <div className="text-base sm:text-lg leading-relaxed text-slate-800 whitespace-pre-wrap py-2 font-normal">
          {post.body}
        </div>

        {/* Live Vote Section */}
        <section
          aria-label="찬반 투표"
          className="mt-8 rounded-2xl bg-slate-50/80 p-6 sm:p-8 border border-slate-200/60"
        >
          <div className="text-center mb-6">
            <h2 className="text-base font-bold text-slate-900">
              이 의견에 동의하십니까?
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              카카오 1계정당 1표가 원칙이며, 언제든 찬반 변경 및 철회가 가능합니다.
            </p>
          </div>

          <VoteButtons
            postId={post.id}
            initialAgree={post.agreeCount}
            initialDisagree={post.disagreeCount}
            canVote={session.kind === "user"}
            authUnavailable={session.kind === "unavailable"}
          />
        </section>
      </article>
    </div>
  );
}
