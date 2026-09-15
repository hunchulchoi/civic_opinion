import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/features/auth/completeLogin", () => ({
  completeLogin: vi.fn(async () => ({
    session: { token: "sess-token-1", expiresAt: new Date(Date.now() + 60000) },
  })),
}));

import { completeLogin } from "@/features/auth/completeLogin";
import { GET as startGet } from "@/app/api/auth/kakao/start/route";
import { GET as callbackGet } from "@/app/api/auth/kakao/callback/route";
import { buildAuthorizeUrl, fetchKakaoProfile, exchangeCodeForToken } from "@/features/auth/kakao";
import { isSafeReturnTo, sanitizeReturnTo, STATE_COOKIE, RETURN_COOKIE } from "@/features/auth/oauthFlow";
import { kakaoConfig } from "@/server/config";

const env = {
  KAKAO_CLIENT_ID: "test-client-id",
  KAKAO_CLIENT_SECRET: "test-secret",
  KAKAO_REDIRECT_URI: "http://localhost:3000/api/auth/kakao/callback",
  APP_BASE_URL: "http://localhost:3000",
};

beforeEach(() => {
  Object.assign(process.env, env);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("buildAuthorizeUrl", () => {
  it("카카오 인가 URL에 필수 파라미터를 포함한다", () => {
    const url = buildAuthorizeUrl({
      clientId: env.KAKAO_CLIENT_ID,
      redirectUri: env.KAKAO_REDIRECT_URI,
      state: "st",
      nonce: "nc",
    });
    expect(url.origin).toBe("https://kauth.kakao.com");
    expect(url.pathname).toBe("/oauth/authorize");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("client_id")).toBe(env.KAKAO_CLIENT_ID);
    expect(url.searchParams.get("redirect_uri")).toBe(env.KAKAO_REDIRECT_URI);
    expect(url.searchParams.get("state")).toBe("st");
    expect(url.searchParams.get("nonce")).toBe("nc");
  });
});

describe("카카오 환경변수 호환", () => {
  it("KAKAO_REST_API_KEY를 client_id로 사용한다", () => {
    const clientId = process.env.KAKAO_CLIENT_ID;
    const restApiKey = process.env.KAKAO_REST_API_KEY;
    delete process.env.KAKAO_CLIENT_ID;
    process.env.KAKAO_REST_API_KEY = "rest-api-key";

    expect(kakaoConfig().clientId).toBe("rest-api-key");

    if (clientId === undefined) delete process.env.KAKAO_CLIENT_ID;
    else process.env.KAKAO_CLIENT_ID = clientId;
    if (restApiKey === undefined) delete process.env.KAKAO_REST_API_KEY;
    else process.env.KAKAO_REST_API_KEY = restApiKey;
  });
});

describe("returnTo 검증", () => {
  it("내부 경로만 허용한다", () => {
    expect(isSafeReturnTo("/posts")).toBe(true);
    expect(isSafeReturnTo("/")).toBe(true);
    expect(isSafeReturnTo("https://evil.com")).toBe(false);
    expect(isSafeReturnTo("//evil.com")).toBe(false);
    expect(isSafeReturnTo("javascript:alert(1)")).toBe(false);
    expect(isSafeReturnTo(null)).toBe(false);
  });

  it("위험한 값은 루트로 대체한다", () => {
    expect(sanitizeReturnTo("/posts?sort=latest")).toBe("/posts?sort=latest");
    expect(sanitizeReturnTo("https://evil.com")).toBe("/");
    expect(sanitizeReturnTo(null)).toBe("/");
  });
});

describe("GET /api/auth/kakao/start", () => {
  it("카카오 인가로 307 리다이렉트하고 state 쿠키를 심는다", async () => {
    const req = new NextRequest("http://localhost:3000/api/auth/kakao/start?returnTo=/posts");
    const res = await startGet(req);
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get("location")!);
    expect(location.origin).toBe("https://kauth.kakao.com");
    const state = location.searchParams.get("state")!;
    expect(state.length).toBeGreaterThan(16);
    const stateCookie = res.cookies.get(STATE_COOKIE);
    expect(stateCookie?.value).toBe(state);
    expect(stateCookie?.httpOnly).toBe(true);
    expect(res.cookies.get(RETURN_COOKIE)?.value).toBe("/posts");
  });

  it("외부 returnTo는 루트로 대체한다", async () => {
    const req = new NextRequest("http://localhost:3000/api/auth/kakao/start?returnTo=https://evil.com");
    const res = await startGet(req);
    expect(res.cookies.get(RETURN_COOKIE)?.value).toBe("/");
  });
});

describe("GET /api/auth/kakao/callback", () => {
  const callbackUrl = (q: string) => `http://localhost:3000/api/auth/kakao/callback?${q}`;

  it("state 불일치 시 오류로 복귀한다", async () => {
    const req = new NextRequest(callbackUrl("code=abc&state=wrong"));
    req.cookies.set(STATE_COOKIE, "right");
    req.cookies.set(RETURN_COOKIE, "/posts");
    const res = await callbackGet(req);
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.pathname).toBe("/posts");
    expect(loc.searchParams.get("auth")).toBe("error");
    expect(res.cookies.get(STATE_COOKIE)?.value).toBe("");
  });

  it("사용자 취소(error=access_denied) 시 취소 복귀한다", async () => {
    const req = new NextRequest(callbackUrl("error=access_denied&state=s1"));
    req.cookies.set(STATE_COOKIE, "s1");
    req.cookies.set(RETURN_COOKIE, "/");
    const res = await callbackGet(req);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.searchParams.get("auth")).toBe("cancelled");
    expect(completeLogin).not.toHaveBeenCalled();
  });

  it("정상 흐름: 토큰 교환 → 프로필 조회 → completeLogin → returnTo 복귀", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "at", token_type: "bearer" }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ id: 12345, properties: { nickname: "홍길동" } }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest(callbackUrl("code=good&state=s2"));
    req.cookies.set(STATE_COOKIE, "s2");
    req.cookies.set(RETURN_COOKIE, "/posts/9");
    const res = await callbackGet(req);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const tokenCall = fetchMock.mock.calls[0];
    expect(String(tokenCall[0])).toContain("kauth.kakao.com/oauth/token");
    const tokenBody = String(tokenCall[1]?.body);
    expect(tokenBody).toContain("client_secret=test-secret");

    expect(completeLogin).toHaveBeenCalledWith(
      expect.objectContaining({ subject: "12345", nickname: "홍길동" }),
      expect.anything(),
    );
    const loc = new URL(res.headers.get("location")!);
    expect(loc.pathname).toBe("/posts/9");
    expect(loc.searchParams.get("auth")).toBeNull();
    const sessionCookie = res.cookies.get("co_session");
    expect(sessionCookie?.value).toBe("sess-token-1");
    expect(sessionCookie?.httpOnly).toBe(true);
  });

  it("토큰 교환 실패 시 오류 복귀한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("bad", { status: 400 })),
    );
    const req = new NextRequest(callbackUrl("code=bad&state=s3"));
    req.cookies.set(STATE_COOKIE, "s3");
    req.cookies.set(RETURN_COOKIE, "/");
    const res = await callbackGet(req);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.searchParams.get("auth")).toBe("error");
  });
});

describe("카카오 API 클라이언트", () => {
  it("exchangeCodeForToken은 서버 secret을 포함해 POST한다", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ access_token: "at" }), { status: 200 }),
    );
    const token = await exchangeCodeForToken("code1", fetchMock as typeof fetch);
    expect(token.access_token).toBe("at");
    const body = new URLSearchParams(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("client_secret")).toBe(env.KAKAO_CLIENT_SECRET);
  });

  it("fetchKakaoProfile은 id를 subject로 변환한다", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ id: 777, kakao_account: { profile: { nickname: "n" } } }),
        { status: 200 },
      ),
    );
    const profile = await fetchKakaoProfile("at", fetchMock as typeof fetch);
    expect(profile.subject).toBe("777");
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      Authorization: "Bearer at",
    });
  });

  it("카카오 오류 응답은 예외를 던진다", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("x", { status: 401 }));
    await expect(exchangeCodeForToken("c", fetchMock as typeof fetch)).rejects.toThrow();
  });
});
