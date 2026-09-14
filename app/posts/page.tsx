import Link from "next/link";
import { query } from "@/server/db";
import { listPosts, listCategories } from "@/features/posts/queries";
import {
  listPostsSchema,
  decodeCursor,
  encodeCursor,
} from "@/server/validation/list";
import { EmptyState, ErrorState } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function PostsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const flat = Object.fromEntries(
    Object.entries(sp).filter(([, v]) => typeof v === "string"),
  ) as Record<string, string>;

  const parsed = listPostsSchema.safeParse(flat);
  if (!parsed.success) {
    return <ErrorState title="잘못된 목록 조건입니다" />;
  }
  const offset = decodeCursor(parsed.data.cursor);
  if (offset < 0) {
    return <ErrorState title="잘못된 페이지 커서입니다" />;
  }

  const [{ items, hasMore }, categories] = await Promise.all([
    listPosts({ query }, parsed.data, offset),
    listCategories({ query }),
  ]);
  const { category, ageBand, sort } = parsed.data;

  const qs = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries({ category, ageBand, sort, ...patch })) {
      if (v) next.set(k, v);
    }
    const s = next.toString();
    return s ? `/posts?${s}` : "/posts";
  };

  return (
    <div>
      <h1 className="text-2xl font-bold">의견 목록</h1>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="카테고리 필터">
        <Link
          href={qs({ category: undefined, cursor: undefined })}
          aria-pressed={!category}
          className={`rounded-full border px-3 py-1 text-sm ${!category ? "border-accent bg-accent text-white" : "border-line bg-white"}`}
        >
          전체
        </Link>
        {categories.map((c) => (
          <Link
            key={c.slug}
            href={qs({ category: c.slug, cursor: undefined })}
            aria-pressed={category === c.slug}
            className={`rounded-full border px-3 py-1 text-sm ${category === c.slug ? "border-accent bg-accent text-white" : "border-line bg-white"}`}
          >
            {c.name}
          </Link>
        ))}
      </div>

      <div className="mt-3 flex gap-4 text-sm" role="group" aria-label="정렬">
        <Link
          href={qs({ sort: "latest", cursor: undefined })}
          aria-current={sort === "latest" ? "true" : undefined}
          className={sort === "latest" ? "font-bold" : "text-muted"}
        >
          최신순
        </Link>
        <Link
          href={qs({ sort: "popular", cursor: undefined })}
          aria-current={sort === "popular" ? "true" : undefined}
          className={sort === "popular" ? "font-bold" : "text-muted"}
        >
          참여순
        </Link>
        {ageBand ? (
          <span className="ml-auto text-muted">연령대 필터: {ageBand}</span>
        ) : null}
      </div>

      {items.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="조건에 맞는 의견이 없습니다"
            hint="필터를 바꾸거나 첫 의견을 작성해 보세요."
          />
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {items.map((p) => (
            <li key={p.id}>
              <Link
                href={`/posts/${p.id}`}
                className="block rounded-lg border border-line bg-white p-4 hover:bg-zinc-50"
              >
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-xs text-muted">
                    [{p.category.name}]
                    {p.ageBand ? ` ${p.ageBand}` : ""}
                  </span>
                  <span className="font-medium">{p.title}</span>
                </div>
                <div className="mt-2 flex gap-4 text-sm">
                  <span className="text-agree">찬성 {p.agreeCount}</span>
                  <span className="text-disagree">반대 {p.disagreeCount}</span>
                  <span className="text-muted">참여 {p.totalCount}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {hasMore ? (
        <div className="mt-6 text-center">
          <Link
            href={qs({ cursor: encodeCursor(offset + parsed.data.limit) })}
            className="rounded-md border border-line bg-white px-4 py-2 text-sm"
          >
            다음 페이지
          </Link>
        </div>
      ) : null}
    </div>
  );
}
