import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getSessionUser,
  unauthorized,
  clearSessionCookie,
} from "@/features/auth/session";
import { withTransaction } from "@/server/db";

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const requestId = randomUUID();
  await withTransaction(async (db) => {
    await db.query(
      `UPDATE users
          SET status = 'WITHDRAWN', withdrawn_at = now(), updated_at = now()
        WHERE id = $1`,
      [user.userId],
    );
    await db.query(
      `UPDATE profiles
          SET display_name = NULL, age_band = NULL, age_source = 'NONE',
              age_updated_at = NULL, updated_at = now()
        WHERE user_id = $1`,
      [user.userId],
    );
    await db.query(
      "UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL",
      [user.userId],
    );
    await db.query(
      "INSERT INTO auth_events(actor_user_id, event_type, result, request_id) VALUES ($1,'WITHDRAW','SUCCESS',$2)",
      [user.userId, requestId],
    );
  });

  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
