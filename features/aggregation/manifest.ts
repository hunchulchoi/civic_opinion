import { createHash } from "node:crypto";
import type { Queryable } from "@/server/migrate";

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
    .join(",")}}`;
}

export function sha256(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export interface DailySnapshot {
  day: string;
  posts: Array<{
    postId: string;
    categorySlug: string;
    agreeCount: number;
    disagreeCount: number;
    totalCount: number;
  }>;
  categories: Array<{
    slug: string;
    agreeCount: number;
    disagreeCount: number;
    totalCount: number;
  }>;
}

export async function collectDailySnapshot(
  db: Queryable,
  day: string,
): Promise<DailySnapshot> {
  const posts = await db.query<{
    id: string;
    slug: string;
    agree: string;
    disagree: string;
  }>(
    `SELECT p.id, c.slug,
       COALESCE(SUM(CASE WHEN v.choice='AGREE' THEN 1 ELSE 0 END),0) AS agree,
       COALESCE(SUM(CASE WHEN v.choice='DISAGREE' THEN 1 ELSE 0 END),0) AS disagree
     FROM posts p
     JOIN categories c ON c.id = p.category_id
     LEFT JOIN votes v ON v.post_id = p.id AND v.status='ACTIVE'
     WHERE p.status='PUBLISHED'
     GROUP BY p.id, c.slug, p.created_at
     ORDER BY p.id`,
  );
  const categories = await db.query<{
    slug: string;
    agree: string;
    disagree: string;
  }>(
    `SELECT c.slug,
       COALESCE(SUM(CASE WHEN v.choice='AGREE' THEN 1 ELSE 0 END),0) AS agree,
       COALESCE(SUM(CASE WHEN v.choice='DISAGREE' THEN 1 ELSE 0 END),0) AS disagree
     FROM categories c
     LEFT JOIN posts p ON p.category_id=c.id AND p.status='PUBLISHED'
     LEFT JOIN votes v ON v.post_id=p.id AND v.status='ACTIVE'
     WHERE c.status='ACTIVE'
     GROUP BY c.id, c.slug, c.sort_order
     ORDER BY c.slug`,
  );
  return {
    day,
    posts: posts.rows.map((r) => {
      const a = Number(r.agree);
      const d = Number(r.disagree);
      return {
        postId: r.id,
        categorySlug: r.slug,
        agreeCount: a,
        disagreeCount: d,
        totalCount: a + d,
      };
    }),
    categories: categories.rows.map((r) => {
      const a = Number(r.agree);
      const d = Number(r.disagree);
      return { slug: r.slug, agreeCount: a, disagreeCount: d, totalCount: a + d };
    }),
  };
}

export interface ManifestRow {
  id: number;
  day: string;
  version: number;
  payload: DailySnapshot;
  payloadHash: string;
  prevHash: string | null;
  chainHash: string;
}

export async function buildDailyManifest(
  db: Queryable,
  day: string,
): Promise<ManifestRow> {
  const snapshot = await collectDailySnapshot(db, day);
  const payloadHash = sha256(canonicalJson(snapshot));

  const versionRes = await db.query<{ next: number }>(
    `SELECT COALESCE(MAX(version),0)+1 AS next FROM daily_manifests WHERE day=$1`,
    [day],
  );
  const version = Number(versionRes.rows[0].next);

  const prev = await db.query<{ chain_hash: string }>(
    `SELECT chain_hash FROM daily_manifests
     WHERE day < $1 OR (day = $1 AND version < $2)
     ORDER BY day DESC, version DESC LIMIT 1`,
    [day, version],
  );
  const prevHash = prev.rows[0]?.chain_hash ?? null;
  const chainHash = sha256(`${prevHash ?? ""}:${payloadHash}`);

  const ins = await db.query<{ id: string }>(
    `INSERT INTO daily_manifests(day, version, payload, payload_hash, prev_hash, chain_hash)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [day, version, JSON.stringify(snapshot), payloadHash, prevHash, chainHash],
  );
  return {
    id: Number(ins.rows[0].id),
    day,
    version,
    payload: snapshot,
    payloadHash,
    prevHash,
    chainHash,
  };
}
