import { query } from "@/server/db";

export async function GET() {
  const res = await query<{
    slug: string;
    name: string;
    description: string | null;
    sort_order: number;
  }>(
    `SELECT slug, name, description, sort_order
       FROM categories
      WHERE status = 'ACTIVE'
      ORDER BY sort_order ASC, slug ASC`,
  );
  return Response.json({
    categories: res.rows.map((r) => ({
      slug: r.slug,
      name: r.name,
      description: r.description,
      sortOrder: r.sort_order,
    })),
  });
}
