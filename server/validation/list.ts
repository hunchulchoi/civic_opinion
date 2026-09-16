import { z } from "zod";
import { AGE_BANDS } from "./profile";

export const POST_SORTS = ["latest", "popular", "relevance"] as const;
export const LIST_LIMIT_DEFAULT = 20;
export const LIST_LIMIT_MAX = 50;
export const SEARCH_Q_MIN = 2;
export const SEARCH_Q_MAX = 100;

export const listPostsSchema = z
  .object({
    category: z.string().min(1).max(64).optional(),
    ageBand: z
      .union([z.enum(AGE_BANDS), z.literal("NONE")])
      .optional(),
    q: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().trim().min(SEARCH_Q_MIN).max(SEARCH_Q_MAX).optional(),
    ),
    sort: z.enum(POST_SORTS).optional(),
    cursor: z.string().max(256).optional(),
    limit: z.coerce.number().int().min(1).max(LIST_LIMIT_MAX).default(LIST_LIMIT_DEFAULT),
  })
  .superRefine((data, ctx) => {
    if (data.q && data.sort === "popular") {
      ctx.addIssue({
        code: "custom",
        path: ["sort"],
        message: "검색 결과는 참여순 정렬을 지원하지 않는다",
      });
    }
  });

export type ListPostsParams = z.infer<typeof listPostsSchema>;

export function effectiveSort(
  p: Pick<ListPostsParams, "q" | "sort">,
): "latest" | "popular" | "relevance" {
  if (p.q) return p.sort === "latest" ? "latest" : "relevance";
  return p.sort === "popular" ? "popular" : "latest";
}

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

export function encodeSearchCursor(
  index: string,
  sort: (string | number)[],
): string {
  return Buffer.from(JSON.stringify({ v: index, s: sort })).toString(
    "base64url",
  );
}

export function decodeSearchCursor(
  cursor: string | undefined,
  index: string,
): (string | number)[] | null {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString());
    if (parsed?.v !== index || !Array.isArray(parsed?.s)) return null;
    if (!parsed.s.every((x: unknown) => ["string", "number"].includes(typeof x))) {
      return null;
    }
    return parsed.s;
  } catch {
    return null;
  }
}
