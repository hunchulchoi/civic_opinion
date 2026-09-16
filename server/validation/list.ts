import { createHash, createHmac, timingSafeEqual } from "node:crypto";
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

export const SUGGEST_LIMIT_DEFAULT = 8;
export const SUGGEST_LIMIT_MAX = 10;

export const suggestQuerySchema = z.object({
  q: z.string().trim().min(SEARCH_Q_MIN).max(SEARCH_Q_MAX),
  category: z.string().min(1).max(64).optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(SUGGEST_LIMIT_MAX)
    .default(SUGGEST_LIMIT_DEFAULT),
});

export type SuggestQuery = z.infer<typeof suggestQuerySchema>;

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

export interface SearchCursorCtx {
  q: string;
  category?: string;
  ageBand?: string;
  sort: "relevance" | "latest";
}

function cursorSecret(): string {
  return (
    process.env.SEARCH_CURSOR_SECRET ??
    process.env.SESSION_SECRET ??
    "civic-opinion-search-cursor-v1"
  );
}

function ctxHash(ctx: SearchCursorCtx): string {
  return createHash("sha256")
    .update(
      JSON.stringify([ctx.q, ctx.category ?? "", ctx.ageBand ?? "", ctx.sort]),
    )
    .digest("hex")
    .slice(0, 16);
}

function signCursor(body: string): string {
  return createHmac("sha256", cursorSecret())
    .update(body)
    .digest("base64url")
    .slice(0, 24);
}

export function encodeSearchCursor(
  index: string,
  sort: (string | number)[],
  ctx: SearchCursorCtx,
): string {
  const body = Buffer.from(
    JSON.stringify({ v: index, s: sort, x: ctxHash(ctx) }),
  ).toString("base64url");
  return `${body}.${signCursor(body)}`;
}

export function decodeSearchCursor(
  cursor: string | undefined,
  index: string,
  ctx: SearchCursorCtx,
): (string | number)[] | null {
  if (!cursor) return null;
  try {
    const dot = cursor.lastIndexOf(".");
    if (dot <= 0) return null;
    const body = cursor.slice(0, dot);
    const sig = cursor.slice(dot + 1);
    const expected = signCursor(body);
    if (
      sig.length !== expected.length ||
      !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    ) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString());
    if (
      parsed?.v !== index ||
      parsed?.x !== ctxHash(ctx) ||
      !Array.isArray(parsed?.s) ||
      parsed.s.length < 1 ||
      parsed.s.length > 3 ||
      !parsed.s.every(
        (x: unknown) => typeof x === "string" || typeof x === "number",
      )
    ) {
      return null;
    }
    return parsed.s;
  } catch {
    return null;
  }
}
