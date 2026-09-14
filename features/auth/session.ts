import { createHash, randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { isProduction } from "@/server/config";
import { query } from "@/server/db";
import type { Queryable } from "@/server/migrate";

export const SESSION_COOKIE = "co_session";
export const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export interface SessionInfo {
  token: string;
  expiresAt: Date;
}

export interface AuthUser {
  userId: string;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(
  db: Queryable,
  userId: string,
): Promise<SessionInfo> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.query(
    "INSERT INTO sessions(token_hash, user_id, expires_at) VALUES ($1,$2,$3)",
    [hashToken(token), userId, expiresAt],
  );
  return { token, expiresAt };
}

export async function getUserBySessionToken(
  token: string,
): Promise<AuthUser | null> {
  const res = await query<{ user_id: string }>(
    `SELECT s.user_id
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1
        AND s.revoked_at IS NULL
        AND s.expires_at > now()
        AND u.status = 'ACTIVE'`,
    [hashToken(token)],
  );
  const row = res.rows[0];
  return row ? { userId: row.user_id } : null;
}

export async function getSessionUser(req: NextRequest): Promise<AuthUser | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return getUserBySessionToken(token);
}

export async function getSessionUserFromCookies(): Promise<AuthUser | null> {
  const { cookies } = await import("next/headers");
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return getUserBySessionToken(token);
}

export async function revokeSession(token: string): Promise<void> {
  await query("UPDATE sessions SET revoked_at = now() WHERE token_hash = $1", [
    hashToken(token),
  ]);
}

export function setSessionCookie(res: NextResponse, session: SessionInfo): void {
  res.cookies.set(SESSION_COOKIE, session.token, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    expires: session.expiresAt,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
}

export function unauthorized(message = "login required") {
  return Response.json({ error: "UNAUTHORIZED", message }, { status: 401 });
}
