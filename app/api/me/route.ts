import { NextRequest } from "next/server";
import { getSessionUser, unauthorized } from "@/features/auth/session";
import { query } from "@/server/db";

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const res = await query<{
    display_name: string | null;
    age_band: string | null;
    age_source: string;
  }>(
    "SELECT display_name, age_band, age_source FROM profiles WHERE user_id = $1",
    [user.userId],
  );
  const p = res.rows[0];
  return Response.json({
    user: {
      displayName: p?.display_name ?? null,
      ageBand: p?.age_band ?? null,
      ageSource: p?.age_source ?? "NONE",
    },
  });
}
