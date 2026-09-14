import { NextRequest } from "next/server";
import { query } from "@/server/db";
import { categoryScoreboard, isValidAgeBand } from "@/features/aggregation/queries";

export async function GET(req: NextRequest) {
  const ageBand = req.nextUrl.searchParams.get("ageBand");
  if (ageBand !== null && !isValidAgeBand(ageBand)) {
    return Response.json({ error: "VALIDATION", field: "ageBand" }, { status: 400 });
  }
  const result = await categoryScoreboard({ query }, { ageBand });
  return Response.json(result);
}
