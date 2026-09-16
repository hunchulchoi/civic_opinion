import Link from "next/link";
import { query } from "@/server/db";
import {
  listPosts,
  listCategories,
  hydratePostsByIds,
  type PostListItem,
} from "@/features/posts/queries";
import { searchPostIds, type SearchHighlight } from "@/features/posts/search";
import { getSearchClient, searchConfig } from "@/server/opensearch";
import { logEvent } from "@/server/log";
import {
  listPostsSchema,
  decodeCursor,
  encodeCursor,
  decodeSearchCursor,
  encodeSearchCursor,
  effectiveSort,
} from "@/server/validation/list";
import { EmptyState, ErrorState } from "@/components/ui";
import { PostSearchForm } from "@/components/PostSearchForm";
import { HighlightedText, normalizeFragment } from "@/components/HighlightedText";

export const dynamic = "force-dynamic";

const CATEGORY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  election: { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" },
  realestate: { bg: "bg-amber-50", text: "text-amber-800", border: "border-amber-200" },
  welfare: { bg: "bg-emerald-50", text: "text-emerald-800", border: "border-emerald-200" },
  local: { bg: "bg-cyan-50", text: "text-cyan-800", border: "border-cyan-200" },
};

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
    const qOnly =
      parsed.error.issues.length > 0 &&
      parsed.error.issues.every((i) => i.path[0] === "q");
    return (
      <ErrorState
        title={qOnly ? "검색어는 2자 이상 100자 이하로 입력해 주세요" : "잘못된 목록 조건입니다"}
      />
    );
  }
  const { category, ageBand, q } = parsed.data;
  const sort = effectiveSort(parsed.data);

  let items: PostListItem[] = [];
  let nextCursor: string | null = null;
  let searchFailed = false;
  let highlights: Record<string, SearchHighlight> = {};
  let categories: Awaited<ReturnType<typeof listCategories>> = [];

  if (q) {
    const cfg = searchConfig();
    const ctx = {
      q,
      category,
      ageBand,
      sort: sort === "latest" ? ("latest" as const) : ("relevance" as const),
    };
    const searchAfter = parsed.data.cursor
      ? decodeSearchCursor(parsed.data.cursor, cfg.readAlias, ctx)
      : undefined;
    if (parsed.data.cursor && !searchAfter) {
      return <ErrorState title="잘못된 페이지 커서입니다" />;
    }
    let result: Awaited<ReturnType<typeof searchPostIds>> | null = null;
    try {
      [result, categories] = await Promise.all([
        searchPostIds(getSearchClient(), cfg.readAlias, {
          q,
          category,
          sort: ctx.sort,
          limit: parsed.data.limit,
          searchAfter: searchAfter ?? undefined,
        }),
        listCategories({ query }),
      ]);
    } catch (err) {
      logEvent("error", "search_unavailable", {
        path: "posts.page",
        err: err instanceof Error ? err.message : String(err),
      });
      searchFailed = true;
      categories = await listCategories({ query }).catch(() => []);
    }
    if (result) {
      // PostgreSQL hydration은 검색 실패와 구분해 그대로 전파한다.
      items = await hydratePostsByIds({ query }, result.ids, ageBand);
      highlights = result.highlights;
      nextCursor = result.nextSort
        ? encodeSearchCursor(cfg.readAlias, result.nextSort, ctx)
        : null;
    }
  } else {
    const offset = decodeCursor(parsed.data.cursor);
    if (offset < 0) {
      return <ErrorState title="잘못된 페이지 커서입니다" />;
    }
    const [list, cats] = await Promise.all([
      listPosts({ query }, parsed.data, offset),
      listCategories({ query }),
    ]);
    categories = cats;
    items = list.items;
    nextCursor = list.hasMore
      ? encodeCursor(offset + parsed.data.limit)
      : null;
  }

  const qs = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries({
      category,
      ageBand,
      q,
      sort: q ? sort : parsed.data.sort,
      ...patch,
    })) {
      if (v) next.set(k, v);
    }
    const s = next.toString();
    return s ? `/posts?${s}` : "/posts";
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Header & Write CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            의견 목록
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            시민들이 직접 발의하고 투표하는 공공 정책 아젠다입니다.
          </p>
        </div>
        <Link
          href="/posts/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-civic-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm shadow-civic/20 hover:bg-civic-700 active:scale-[0.98] spring self-start sm:self-auto"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
          </svg>
          새 의견 작성하기
        </Link>
      </div>

      {/* Filter and Sort Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-4">
        {/* Search */}
        <PostSearchForm
          q={q}
          category={category}
          ageBand={ageBand}
          resetHref={qs({ q: undefined, cursor: undefined, sort: undefined })}
        />

        {/* Categories */}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="카테고리 필터">
          <span className="text-xs font-bold text-slate-400 mr-1">분야:</span>
          <Link
            href={qs({ category: undefined, cursor: undefined })}
            aria-pressed={!category}
            className={`rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-all ${
              !category
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
            }`}
          >
            전체
          </Link>
          {categories.map((c) => (
            <Link
              key={c.slug}
              href={qs({ category: c.slug, cursor: undefined })}
              aria-pressed={category === c.slug}
              className={`rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-all ${
                category === c.slug
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
              }`}
            >
              {c.name}
            </Link>
          ))}
        </div>

        {/* Sort Controls & Active Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl" role="group" aria-label="정렬">
            {q ? (
              <Link
                href={qs({ sort: "relevance", cursor: undefined })}
                aria-current={sort === "relevance" ? "true" : undefined}
                className={`rounded-lg px-3 py-1 text-xs font-bold transition-all ${
                  sort === "relevance"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                관련도순
              </Link>
            ) : null}
            <Link
              href={qs({ sort: "latest", cursor: undefined })}
              aria-current={sort === "latest" ? "true" : undefined}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition-all ${
                sort === "latest"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              최신순
            </Link>
            {!q ? (
              <Link
                href={qs({ sort: "popular", cursor: undefined })}
                aria-current={sort === "popular" ? "true" : undefined}
                className={`rounded-lg px-3 py-1 text-xs font-bold transition-all ${
                  sort === "popular"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                참여순
              </Link>
            ) : null}
          </div>

          {ageBand ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 border border-blue-200">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
              연령대 필터: {ageBand}
            </div>
          ) : null}
        </div>
      </div>

      {/* Posts Feed */}
      {searchFailed ? (
        <div className="mt-8">
          <ErrorState
            title="검색 서비스를 사용할 수 없습니다"
            detail="잠시 후 다시 시도해 주세요. 일반 목록은 정상적으로 볼 수 있습니다."
          />
        </div>
      ) : items.length === 0 ? (
        <div className="mt-8 space-y-4">
          <EmptyState
            title={
              q ? `"${q}" 검색 결과가 없습니다` : "조건에 맞는 의견이 없습니다"
            }
            hint={
              q
                ? nextCursor
                  ? "이 페이지에는 표시할 결과가 없습니다. 다음 페이지에서 이어집니다."
                  : "다른 검색어를 입력하거나 필터를 바꿔 보세요."
                : "필터를 바꾸거나 첫 의견을 작성해 보세요."
            }
          />
        </div>
      ) : (
        <ul className="space-y-3.5">
          {items.map((p) => {
            const catColor = CATEGORY_COLORS[p.category.slug] ?? {
              bg: "bg-slate-100",
              text: "text-slate-700",
              border: "border-slate-200",
            };
            const agreePercent =
              p.totalCount > 0 ? Math.round((p.agreeCount / p.totalCount) * 100) : 50;

            return (
              <li key={p.id}>
                <Link
                  href={`/posts/${p.id}`}
                  className="group block rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm hover:border-blue-300 hover:shadow-md transition-all"
                >
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span
                      className={`inline-flex items-center rounded-lg px-2.5 py-0.5 text-xs font-bold border ${catColor.bg} ${catColor.text} ${catColor.border}`}
                    >
                      {p.category.name}
                    </span>
                    {p.ageBand ? (
                      <span className="inline-flex items-center rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        작성자 {p.ageBand}
                      </span>
                    ) : null}
                    <span className="text-xs text-slate-400 ml-auto">
                      {new Date(p.createdAt).toLocaleDateString("ko-KR")}
                    </span>
                  </div>

                  <h2 className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-blue-600 transition-colors leading-snug">
                    {q && highlights[p.id]?.title?.length ? (
                      <HighlightedText fragment={highlights[p.id].title![0]} />
                    ) : (
                      p.title
                    )}
                  </h2>

                  {q && highlights[p.id]?.body?.length ? (
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
                      {highlights[p.id]
                        .body!.map(normalizeFragment)
                        .filter(Boolean)
                        .map((frag, i) => (
                          <span key={i}>
                            {i > 0 ? " … " : null}
                            <HighlightedText fragment={frag} />
                          </span>
                        ))}
                    </p>
                  ) : null}

                  {/* Vote Metric Bar */}
                  <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                    <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold">
                      <span className="inline-flex items-center gap-1.5 text-blue-600 font-bold">
                        <span className="h-2 w-2 rounded-full bg-blue-600" />
                        찬성 {p.agreeCount}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-red-600 font-bold">
                        <span className="h-2 w-2 rounded-full bg-red-600" />
                        반대 {p.disagreeCount}
                      </span>
                      <span className="text-slate-400 font-normal">
                        참여 {p.totalCount}
                      </span>
                    </div>

                    {p.totalCount > 0 ? (
                      <div className="flex items-center gap-2 sm:w-44">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 flex gap-0.5">
                          <div
                            className="h-full rounded-full bg-blue-500"
                            style={{ width: `${agreePercent}%` }}
                          />
                          <div
                            className="h-full rounded-full bg-red-500"
                            style={{ width: `${100 - agreePercent}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">
                          {agreePercent}%
                        </span>
                      </div>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {/* Pagination */}
      {nextCursor ? (
        <div className="mt-8 text-center">
          <Link
            href={qs({ cursor: nextCursor })}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50 hover:border-slate-300 active:scale-98 transition-all"
          >
            다음 페이지
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
            </svg>
          </Link>
        </div>
      ) : null}
    </div>
  );
}
