import { randomBytes } from "node:crypto";
import type { NextResponse } from "next/server";
import { isProduction } from "@/server/config";

export const STATE_COOKIE = "co_oauth_state";
export const NONCE_COOKIE = "co_oauth_nonce";
export const RETURN_COOKIE = "co_oauth_return";

const COOKIE_PATH = "/api/auth/kakao";
const COOKIE_MAX_AGE = 600;

export function newOAuthState(): { state: string; nonce: string } {
  return {
    state: randomBytes(24).toString("base64url"),
    nonce: randomBytes(24).toString("base64url"),
  };
}

export function isSafeReturnTo(value: string | null | undefined): boolean {
  if (!value) return false;
  return value.startsWith("/") && !value.startsWith("//");
}

export function sanitizeReturnTo(value: string | null | undefined): string {
  return isSafeReturnTo(value) ? value! : "/";
}

export function setOAuthCookies(
  res: NextResponse,
  values: { state: string; nonce: string; returnTo: string },
): void {
  const opts = {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax" as const,
    path: COOKIE_PATH,
    maxAge: COOKIE_MAX_AGE,
  };
  res.cookies.set(STATE_COOKIE, values.state, opts);
  res.cookies.set(NONCE_COOKIE, values.nonce, opts);
  res.cookies.set(RETURN_COOKIE, values.returnTo, opts);
}

export function clearOAuthCookies(res: NextResponse): void {
  for (const name of [STATE_COOKIE, NONCE_COOKIE, RETURN_COOKIE]) {
    res.cookies.set(name, "", { path: COOKIE_PATH, maxAge: 0 });
  }
}
