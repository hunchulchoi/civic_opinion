import { NextRequest } from "next/server";
import { getSessionUser, unauthorized } from "@/features/auth/session";
import { query } from "@/server/db";
import { createPostSchema } from "@/server/validation/post";
import {
  listPostsSchema,
  decodeCursor,
  encodeCursor,
} from "@/server/validation/list";

export async function GET(req: NextRequest) {
  const params = Object.fromEntries(req.nextUrl.searchParams.entries());
  const parsed = listPostsSchema.safeParse(params);
  if (!parsed.success) {
    return Response.json(
      { error: "VALIDATION", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const { category, ageBand, sort, cursor, limit } = parsed.data;
  const offset = decodeCursor(cursor);
  if (offset < 0) {
    return Response.json({ error: "INVALID_CURSOR" }, { status: 400 });
  }

  const where: string[] = ["p.status = 'PUBLISHED'", "c.status = 'ACTIVE'"];
  const args: unknown[] = [];
  if (category) {
    args.push(category);
    where.push(`c.slug = $${args.length}`);
  }
  if (ageBand) {
    if (ageBand === "NONE") {
      where.push(
        "(CASE WHEN p.show_age_band THEN pr.age_band ELSE NULL END) IS NULL",
      );
    } else {
      args.push(ageBand);
      where.push(
        `(CASE WHEN p.show_age_band THEN pr.age_band ELSE NULL END) = $${args.length}`,
      );
    }
  }

  const orderBy =
    sort === "popular"
      ? "participation DESC, p.created_at DESC, p.id DESC"
      : "p.created_at DESC, p.id DESC";

  args.push(limit + 1, offset);
  const sql = `
    SELECT p.id, p.title, p.created_at,
           c.slug AS category_slug, c.name AS category_name,
           (CASE WHEN p.show_age_band THEN pr.age_band ELSE NULL END) AS age_band,
           COALESCE(v.agree_count, 0)::int AS agree_count,
           COALESCE(v.disagree_count, 0)::int AS disagree_count,
           (COALESCE(v.agree_count, 0) + COALESCE(v.disagree_count, 0))::int AS participation
      FROM posts p
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN profiles pr ON pr.user_id = p.author_user_id
      LEFT JOIN (
        SELECT post_id,
               count(*) FILTER (WHERE choice = 'AGREE') AS agree_count,
               count(*) FILTER (WHERE choice = 'DISAGREE') AS disagree_count
          FROM votes WHERE status = 'ACTIVE' GROUP BY post_id
      ) v ON v.post_id = p.id
     WHERE ${where.join(" AND ")}
     ORDER BY ${orderBy}
     LIMIT $${args.length - 1} OFFSET $${args.length}`;

  const res = await query<{
    id: string;
    title: string;
    created_at: Date;
    category_slug: string;
    category_name: string;
    age_band: string | null;
    agree_count: number;
    disagree_count: number;
    participation: number;
  }>(sql, args);

  const rows = res.rows;
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);
  return Response.json({
    items: items.map((r) => ({
      id: r.id,
      title: r.title,
      category: { slug: r.category_slug, name: r.category_name },
      ageBand: r.age_band,
      agreeCount: r.agree_count,
      disagreeCount: r.disagree_count,
      totalCount: r.participation,
      createdAt: r.created_at,
    })),
    nextCursor: hasMore ? encodeCursor(offset + limit) : null,
    countedAt: new Date().toISOString(),
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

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
