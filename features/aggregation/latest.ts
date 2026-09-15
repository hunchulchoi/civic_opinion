import type { Queryable } from "@/server/migrate";

export async function getLatestManifestDay(db: Queryable): Promise<string | null> {
  const result = await db.query<{ day: string }>(
    "SELECT day::text AS day FROM daily_manifests ORDER BY day DESC, version DESC LIMIT 1",
  );
  return result.rows[0]?.day ?? null;
}
