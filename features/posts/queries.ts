import type { Queryable } from "@/server/migrate";
import type { ListPostsParams } from "@/server/validation/list";

export interface CategoryItem {
  slug: string;
  name: string;
  description: string | null;
}

export async function listCategories(db: Queryable): Promise<CategoryItem[]> {
  const res = await db.query<{
    slug: string;
    name: string;
    description: string | null;
  }>(
    `SELECT slug, name, description FROM categories
      WHERE status='ACTIVE' ORDER BY sort_order, slug`,
  );
  return res.rows;
}

export interface PostListItem {
  id: string;
  title: string;
  category: { slug: string; name: string };
  ageBand: string | null;
  agreeCount: number;
  disagreeCount: number;
  totalCount: number;
  createdAt: Date;
}

export async function listPosts(
  db: Queryable,
  params: ListPostsParams,
  offset: number,
): Promise<{ items: PostListItem[]; hasMore: boolean }> {
  const { category, ageBand, sort, limit } = params;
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
  const res = await db.query<{
    id: string;
    title: string;
    created_at: Date;
    category_slug: string;
    category_name: string;
    age_band: string | null;
    agree_count: number;
    disagree_count: number;
    participation: number;
  }>(
    `SELECT p.id, p.title, p.created_at,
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
     LIMIT $${args.length - 1} OFFSET $${args.length}`,
    args,
  );
  const rows = res.rows;
  return {
    hasMore: rows.length > limit,
    items: rows.slice(0, limit).map((r) => ({
      id: r.id,
      title: r.title,
      category: { slug: r.category_slug, name: r.category_name },
      ageBand: r.age_band,
      agreeCount: r.agree_count,
      disagreeCount: r.disagree_count,
      totalCount: r.participation,
      createdAt: r.created_at,
    })),
  };
}

export async function hydratePostsByIds(
  db: Queryable,
  ids: string[],
  ageBand?: string,
): Promise<PostListItem[]> {
  if (!ids.length) return [];
  const where: string[] = [
    "p.id = ANY($1::uuid[])",
    "p.status = 'PUBLISHED'",
    "c.status = 'ACTIVE'",
  ];
  const args: unknown[] = [ids];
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
  const res = await db.query<{
    id: string;
    title: string;
    created_at: Date;
    category_slug: string;
    category_name: string;
    age_band: string | null;
    agree_count: number;
    disagree_count: number;
    participation: number;
  }>(
    `SELECT p.id, p.title, p.created_at,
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
     ORDER BY array_position($1::uuid[], p.id)`,
    args,
  );
  return res.rows.map((r) => ({
    id: r.id,
    title: r.title,
    category: { slug: r.category_slug, name: r.category_name },
    ageBand: r.age_band,
    agreeCount: r.agree_count,
    disagreeCount: r.disagree_count,
    totalCount: r.participation,
    createdAt: r.created_at,
  }));
}

export interface PostDetail {
  id: string;
  title: string;
  body: string;
  category: { slug: string; name: string };
  ageBand: string | null;
  agreeCount: number;
  disagreeCount: number;
  totalCount: number;
  createdAt: Date;
}

export async function getPost(
  db: Queryable,
  postId: string,
): Promise<PostDetail | null> {
  const res = await db.query<{
    id: string;
    title: string;
    body: string;
    created_at: Date;
    category_slug: string;
    category_name: string;
    age_band: string | null;
    agree_count: number;
    disagree_count: number;
  }>(
    `SELECT p.id, p.title, p.body, p.created_at,
            c.slug AS category_slug, c.name AS category_name,
            (CASE WHEN p.show_age_band THEN pr.age_band ELSE NULL END) AS age_band,
            COALESCE(v.agree_count, 0)::int AS agree_count,
            COALESCE(v.disagree_count, 0)::int AS disagree_count
       FROM posts p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN profiles pr ON pr.user_id = p.author_user_id
       LEFT JOIN (
         SELECT post_id,
                count(*) FILTER (WHERE choice='AGREE') AS agree_count,
                count(*) FILTER (WHERE choice='DISAGREE') AS disagree_count
           FROM votes WHERE status='ACTIVE' GROUP BY post_id
       ) v ON v.post_id = p.id
      WHERE p.id = $1 AND p.status = 'PUBLISHED'`,
    [postId],
  );
  const r = res.rows[0];
  if (!r) return null;
  return {
    id: r.id,
    title: r.title,
    body: r.body,
    category: { slug: r.category_slug, name: r.category_name },
    ageBand: r.age_band,
    agreeCount: r.agree_count,
    disagreeCount: r.disagree_count,
    totalCount: r.agree_count + r.disagree_count,
    createdAt: r.created_at,
  };
}
