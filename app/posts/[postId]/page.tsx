import { notFound } from "next/navigation";
import { query } from "@/server/db";
import { getPost } from "@/features/posts/queries";
import { VoteButtons } from "./VoteButtons";

export const dynamic = "force-dynamic";

export default async function PostPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  const post = await getPost({ query }, postId).catch(() => null);
  if (!post) notFound();

  return (
    <article>
      <p className="text-sm text-muted">
        [{post.category.name}]
        {post.ageBand ? ` · 작성자 ${post.ageBand}` : ""} ·{" "}
        {new Date(post.createdAt).toLocaleDateString("ko-KR")}
      </p>
      <h1 className="mt-2 text-2xl font-bold">{post.title}</h1>
      <p className="mt-6 whitespace-pre-wrap leading-relaxed">{post.body}</p>

      <section aria-label="찬반 투표" className="mt-10">
        <VoteButtons
          postId={post.id}
          initialAgree={post.agreeCount}
          initialDisagree={post.disagreeCount}
        />
      </section>
    </article>
  );
}
