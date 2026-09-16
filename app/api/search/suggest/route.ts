import { NextRequest } from "next/server";
import { suggestQuerySchema } from "@/server/validation/list";
import { searchSuggestions } from "@/features/posts/search";
import { getSearchClient, searchConfig } from "@/server/opensearch";
import { checkRateLimit } from "@/server/rateLimit";
import { logEvent } from "@/server/log";

function suggestRateLimit() {
  return Number(process.env.SUGGEST_RATE_LIMIT ?? 30);
}

export async function GET(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  const rl = checkRateLimit(`suggest:${ip}`, suggestRateLimit(), 60_000);
  if (!rl.allowed) {
    return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  const parsed = suggestQuerySchema.safeParse(
    Object.fromEntries(req.nextUrl.searchParams.entries()),
  );
  if (!parsed.success) {
    return Response.json(
      { error: "VALIDATION", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const cfg = searchConfig();
    const suggestions = await searchSuggestions(
      getSearchClient(),
      cfg.readAlias,
      parsed.data,
    );
    return Response.json({ suggestions });
  } catch (err) {
    logEvent("error", "suggest_unavailable", {
      path: "search.suggest",
      err: err instanceof Error ? err.message : String(err),
    });
    return Response.json({ error: "SEARCH_UNAVAILABLE" }, { status: 503 });
  }
}
