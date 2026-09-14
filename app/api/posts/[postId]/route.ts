import { query } from "@/server/db";
import { z } from "zod";

const idSchema = z.string().uuid();

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ postId: string }> },
) {
  const { postId } = await ctx.params;
  if (!idSchema.safeParse(postId).success) {
    return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const res = await query<{
    id: string;
    title: string;
    body: string;
    created_at: Date;
    show_age_band: boolean;
    category_slug: string;
    category_name: string;
    age_band: string | null;
    agree_count: number;
    disagree_count: number;
  }>(
    `SELECT p.id, p.title, p.body, p.created_at, p.show_age_band,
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
  if (!r) return Response.json({ error: "NOT_FOUND" }, { status: 404 });

  return Response.json({
    post: {
      id: r.id,
      title: r.title,
      body: r.body,
      category: { slug: r.category_slug, name: r.category_name },
      ageBand: r.age_band,
      agreeCount: r.agree_count,
      disagreeCount: r.disagree_count,
      totalCount: r.agree_count + r.disagree_count,
      createdAt: r.created_at,
      countedAt: new Date().toISOString(),
    },
  });
}
