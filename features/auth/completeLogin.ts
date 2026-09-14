import { withTransaction, query } from "@/server/db";
import type { KakaoProfile } from "./kakao";
import { createSession, type SessionInfo } from "./session";
import { provisionKakaoUser } from "./provision";

export interface LoginContext {
  requestId: string;
}

export interface LoginResult {
  redirectTo?: string;
  session: SessionInfo;
}

export async function completeLogin(
  profile: KakaoProfile,
  ctx: LoginContext,
): Promise<LoginResult> {
  const { userId, created } = await provisionKakaoUser(profile);
  const session = await withTransaction((db) => createSession(db, userId));
  await query(
    "INSERT INTO auth_events(actor_user_id, event_type, result, request_id) VALUES ($1,$2,'SUCCESS',$3)",
    [userId, created ? "SIGNUP" : "LOGIN", ctx.requestId],
  );
  return { session };
}
