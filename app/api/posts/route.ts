import { NextRequest } from "next/server";
import { getSessionUser, unauthorized } from "@/features/auth/session";
import { query } from "@/server/db";
import { createPostSchema } from "@/server/validation/post";
import {
  listPostsSchema,
  decodeCursor,
  encodeCursor,
  decodeSearchCursor,
  encodeSearchCursor,
  effectiveSort,
} from "@/server/validation/list";
import { listPosts, hydratePostsByIds } from "@/features/posts/queries";
import { searchPostIds } from "@/features/posts/search";
import { getSearchClient, searchConfig } from "@/server/opensearch";
import { checkRateLimit } from "@/server/rateLimit";
import { logEvent } from "@/server/log";

function postRateLimit() {
  return Number(process.env.POST_RATE_LIMIT ?? 10);
}

export async function GET(req: NextRequest) {
  const params = Object.fromEntries(req.nextUrl.searchParams.entries());
  const parsed = listPostsSchema.safeParse(params);
  if (!parsed.success) {
    return Response.json(
      { error: "VALIDATION", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const { q } = parsed.data;
  if (q) {
    const cfg = searchConfig();
    const ctx = {
      q,
      category: parsed.data.category,
      ageBand: parsed.data.ageBand,
      sort: effectiveSort(parsed.data) === "latest" ? ("latest" as const) : ("relevance" as const),
    };
    const searchAfter = parsed.data.cursor
      ? decodeSearchCursor(parsed.data.cursor, cfg.readAlias, ctx)
      : undefined;
    if (parsed.data.cursor && !searchAfter) {
      return Response.json({ error: "INVALID_CURSOR" }, { status: 400 });
    }
    let result: Awaited<ReturnType<typeof searchPostIds>>;
    try {
      result = await searchPostIds(getSearchClient(), cfg.readAlias, {
        q,
        category: parsed.data.category,
        sort: ctx.sort,
        limit: parsed.data.limit,
        searchAfter: searchAfter ?? undefined,
      });
    } catch (err) {
      logEvent("error", "search_unavailable", {
        path: "posts.search",
        err: err instanceof Error ? err.message : String(err),
      });
      return Response.json(
        { error: "SEARCH_UNAVAILABLE" },
        { status: 503 },
      );
    }
    const items = await hydratePostsByIds(
      { query },
      result.ids,
      parsed.data.ageBand,
    );
    return Response.json({
      items: items.map((i) => ({
        ...i,
        highlight: result.highlights[i.id] ?? null,
      })),
      nextCursor: result.nextSort
        ? encodeSearchCursor(cfg.readAlias, result.nextSort, ctx)
        : null,
      countedAt: new Date().toISOString(),
    });
  }

  const offset = decodeCursor(parsed.data.cursor);
  if (offset < 0) {
    return Response.json({ error: "INVALID_CURSOR" }, { status: 400 });
  }

  const { items, hasMore } = await listPosts({ query }, parsed.data, offset);
  return Response.json({
    items,
    nextCursor: hasMore ? encodeCursor(offset + parsed.data.limit) : null,
    countedAt: new Date().toISOString(),
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const rl = checkRateLimit(`post:${user.userId}`, postRateLimit(), 60_000);
  if (!rl.allowed) {
    logEvent("warn", "rate_limited", { userId: user.userId, path: "posts.post" });
    return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  const parsed = createPostSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success) {
    return Response.json(
      { error: "VALIDATION", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { title, body, category, showAgeBand } = parsed.data;
  const cat = await query<{ id: string }>(
    "SELECT id FROM categories WHERE slug = $1 AND status = 'ACTIVE'",
    [category],
  );
  const categoryId = cat.rows[0]?.id;
  if (!categoryId) {
    return Response.json(
      { error: "INVALID_CATEGORY", message: "유효하지 않은 카테고리" },
      { status: 400 },
    );
  }

  const inserted = await query<{ id: string }>(
    `INSERT INTO posts(author_user_id, category_id, title, body, show_age_band)
     VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [user.userId, categoryId, title, body, showAgeBand],
  );
  const postId = inserted.rows[0].id;
  return Response.json(
    { postId, redirectTo: `/posts/${postId}` },
    { status: 201 },
  );
}
