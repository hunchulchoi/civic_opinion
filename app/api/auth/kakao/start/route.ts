import { NextRequest, NextResponse } from "next/server";
import { kakaoConfig } from "@/server/config";
import { buildAuthorizeUrl } from "@/features/auth/kakao";
import {
  newOAuthState,
  sanitizeReturnTo,
  setOAuthCookies,
} from "@/features/auth/oauthFlow";

export async function GET(req: NextRequest) {
  const returnTo = sanitizeReturnTo(req.nextUrl.searchParams.get("returnTo"));
  const { state, nonce } = newOAuthState();
  const config = kakaoConfig();
  const url = buildAuthorizeUrl({
    clientId: config.clientId,
    redirectUri: config.redirectUri,
    state,
    nonce,
  });
  const res = NextResponse.redirect(url, 307);
  setOAuthCookies(res, { state, nonce, returnTo });
  return res;
}
