import { z } from "zod";
import { AGE_BANDS } from "./profile";

export const POST_SORTS = ["latest", "popular"] as const;
export const LIST_LIMIT_DEFAULT = 20;
export const LIST_LIMIT_MAX = 50;

export const listPostsSchema = z.object({
  category: z.string().min(1).max(64).optional(),
  ageBand: z
    .union([z.enum(AGE_BANDS), z.literal("NONE")])
    .optional(),
  sort: z.enum(POST_SORTS).default("latest"),
  cursor: z.string().max(256).optional(),
  limit: z.coerce.number().int().min(1).max(LIST_LIMIT_MAX).default(LIST_LIMIT_DEFAULT),
});

export type ListPostsParams = z.infer<typeof listPostsSchema>;

export function encodeCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ o: offset })).toString("base64url");
}

export function decodeCursor(cursor: string | undefined): number {
  if (!cursor) return 0;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString());
    const o = parsed?.o;
    return Number.isInteger(o) && o >= 0 ? o : -1;
  } catch {
    return -1;
  }
}
