import { query } from "@/server/db";

export async function GET() {
  try {
    await query("SELECT 1");
    return Response.json({ status: "ok", db: "up", ts: new Date().toISOString() });
  } catch {
    return Response.json(
      { status: "degraded", db: "down", ts: new Date().toISOString() },
      { status: 503 },
    );
  }
}
