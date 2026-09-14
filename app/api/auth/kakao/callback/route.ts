import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { appBaseUrl } from "@/server/config";
import { exchangeCodeForToken, fetchKakaoProfile } from "@/features/auth/kakao";
import { completeLogin } from "@/features/auth/completeLogin";
import { setSessionCookie } from "@/features/auth/session";
import {
  STATE_COOKIE,
  RETURN_COOKIE,
  clearOAuthCookies,
} from "@/features/auth/oauthFlow";

function redirectWith(res: NextResponse): NextResponse {
  clearOAuthCookies(res);
  return res;
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const cookieReturnTo = req.cookies.get(RETURN_COOKIE)?.value;
  const returnTo =
    cookieReturnTo && cookieReturnTo.startsWith("/") && !cookieReturnTo.startsWith("//")
      ? cookieReturnTo
      : "/";

  const fail = (marker: "error" | "cancelled") => {
    const url = new URL(returnTo, appBaseUrl());
    url.searchParams.set("auth", marker);
    return redirectWith(NextResponse.redirect(url, 307));
  };

  if (params.get("error")) return fail("cancelled");

  const state = params.get("state");
  const expectedState = req.cookies.get(STATE_COOKIE)?.value;
  if (!state || !expectedState || state !== expectedState) return fail("error");

  const code = params.get("code");
  if (!code) return fail("error");

  try {
    const token = await exchangeCodeForToken(code);
    const profile = await fetchKakaoProfile(token.access_token);
    const result = await completeLogin(profile, { requestId: randomUUID() });
    const target = result.redirectTo ?? returnTo;
    const res = NextResponse.redirect(new URL(target, appBaseUrl()), 307);
    setSessionCookie(res, result.session);
    return redirectWith(res);
  } catch {
    return fail("error");
  }
}
