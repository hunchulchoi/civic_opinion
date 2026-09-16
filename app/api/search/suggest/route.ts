import { NextRequest } from "next/server";
import { suggestQuerySchema } from "@/server/validation/list";
import { searchSuggestions } from "@/features/posts/search";
import { getSearchClient, searchConfig } from "@/server/opensearch";
import { checkRateLimit } from "@/server/rateLimit";
import { logEvent } from "@/server/log";

function suggestRateLimit() {
  const n = Number(process.env.SUGGEST_RATE_LIMIT ?? 30);
  return Number.isInteger(n) && n > 0 ? n : 30;
}

function clientIp(req: NextRequest): string {
  // 신뢰 프록시(Traefik)가 말단에 실제 접속 IP를 붙이므로 마지막 항목을 쓴다.
  const xff = req.headers.get("x-forwarded-for")?.split(",").pop()?.trim();
  return xff || "anon";
}

export async function GET(req: NextRequest) {
  const ip = clientIp(req);
  const rl = checkRateLimit(`suggest:${ip}`, suggestRateLimit(), 60_000);
  if (!rl.allowed) {
    return Response.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": "60" } },
    );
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
