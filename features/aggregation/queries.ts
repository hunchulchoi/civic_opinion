import type { Queryable } from "@/server/migrate";

export interface CategoryScore {
  slug: string;
  name: string;
  agreeCount: number;
  disagreeCount: number;
  totalCount: number;
  postCount: number;
  rank: number;
}

export interface ScoreboardResult {
  categories: CategoryScore[];
  filters: { ageBand: string | null };
  countedAt: string;
}

const AGE_BANDS = new Set([
  "10대", "20대", "30대", "40대", "50대", "60대", "70대", "80대 이상",
]);

export function isValidAgeBand(v: string): boolean {
  return AGE_BANDS.has(v);
}

export async function categoryScoreboard(
  db: Queryable,
  opts: { ageBand?: string | null } = {},
): Promise<ScoreboardResult> {
  const ageBand = opts.ageBand ?? null;
  const res = await db.query<{
    slug: string;
    name: string;
    agree: string;
    disagree: string;
    posts: string;
  }>(
    `SELECT c.slug, c.name,
       COALESCE(SUM(CASE WHEN v.choice='AGREE' THEN 1 ELSE 0 END),0) AS agree,
       COALESCE(SUM(CASE WHEN v.choice='DISAGREE' THEN 1 ELSE 0 END),0) AS disagree,
       COUNT(DISTINCT p.id) AS posts
     FROM categories c
     LEFT JOIN posts p
       ON p.category_id = c.id AND p.status = 'PUBLISHED'
     LEFT JOIN votes v
       ON v.post_id = p.id AND v.status = 'ACTIVE'
       AND ($1::text IS NULL OR EXISTS (
         SELECT 1 FROM profiles pr
         WHERE pr.user_id = v.user_id AND pr.age_band = $1
       ))
     WHERE c.status = 'ACTIVE'
     GROUP BY c.id, c.slug, c.name, c.sort_order
     ORDER BY c.sort_order, c.slug`,
    [ageBand],
  );
  const rows = res.rows.map((r) => {
    const agreeCount = Number(r.agree);
    const disagreeCount = Number(r.disagree);
    return {
      slug: r.slug,
      name: r.name,
      agreeCount,
      disagreeCount,
      totalCount: agreeCount + disagreeCount,
      postCount: Number(r.posts),
    };
  });
  const ranked = [...rows].sort(
    (a, b) =>
      b.totalCount - a.totalCount ||
      b.agreeCount - a.agreeCount ||
      a.slug.localeCompare(b.slug),
  );
  const rankOf = new Map(ranked.map((r, i) => [r.slug, i + 1]));
  return {
    categories: rows.map((r) => ({ ...r, rank: rankOf.get(r.slug)! })),
    filters: { ageBand },
    countedAt: new Date().toISOString(),
  };
}
