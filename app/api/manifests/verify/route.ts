import { NextRequest } from "next/server";
import { z } from "zod";
import { query } from "@/server/db";
import { verifyManifest } from "@/features/aggregation/verify";

const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function GET(req: NextRequest) {
  const day = req.nextUrl.searchParams.get("day");
  const parsed = daySchema.safeParse(day);
  if (!parsed.success) {
    return Response.json({ error: "VALIDATION", field: "day" }, { status: 400 });
  }
  const result = await verifyManifest({ query }, parsed.data);
  if (!result) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  return Response.json(result);
}
