import { NextRequest } from "next/server";
import { getSessionUser, unauthorized } from "@/features/auth/session";
import { query } from "@/server/db";
import { updateProfileSchema } from "@/server/validation/profile";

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

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const parsed = updateProfileSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: "VALIDATION", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { ageBand } = parsed.data;
  await query(
    `UPDATE profiles
        SET age_band = $1,
            age_source = $2,
            age_updated_at = now(),
            updated_at = now()
      WHERE user_id = $3`,
    [ageBand, ageBand ? "SELF_DECLARED" : "NONE", user.userId],
  );
  return Response.json({ ok: true, ageBand });
}
