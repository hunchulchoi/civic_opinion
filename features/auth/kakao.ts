import { kakaoConfig } from "@/server/config";

const KAKAO_AUTHORIZE_URL = "https://kauth.kakao.com/oauth/authorize";
const KAKAO_TOKEN_URL = "https://kauth.kakao.com/oauth/token";
const KAKAO_USERINFO_URL = "https://kapi.kakao.com/v2/user/me";

export interface KakaoProfile {
  subject: string;
  nickname?: string;
  ageRange?: string;
}

interface AuthorizeParams {
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
}

export function buildAuthorizeUrl(params: AuthorizeParams): URL {
  const url = new URL(KAKAO_AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("state", params.state);
  url.searchParams.set("nonce", params.nonce);
  return url;
}

export interface KakaoToken {
  access_token: string;
  token_type?: string;
  refresh_token?: string;
  expires_in?: number;
}

export async function exchangeCodeForToken(
  code: string,
  fetchImpl: typeof fetch = fetch,
): Promise<KakaoToken> {
  const config = kakaoConfig();
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
    code,
  });
  const res = await fetchImpl(KAKAO_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`kakao token exchange failed: ${res.status}`);
  return (await res.json()) as KakaoToken;
}

export async function fetchKakaoProfile(
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<KakaoProfile> {
  const res = await fetchImpl(KAKAO_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`kakao userinfo failed: ${res.status}`);
  const data = (await res.json()) as {
    id: number;
    properties?: { nickname?: string };
    kakao_account?: {
      profile?: { nickname?: string };
      age_range?: string;
      age_range_needs_agreement?: boolean;
    };
  };
  return {
    subject: String(data.id),
    nickname:
      data.kakao_account?.profile?.nickname ?? data.properties?.nickname,
    ageRange:
      data.kakao_account?.age_range_needs_agreement === false
        ? data.kakao_account?.age_range
        : undefined,
  };
}
