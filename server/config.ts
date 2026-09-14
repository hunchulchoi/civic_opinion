export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env: ${name}`);
  return value;
}

export function appBaseUrl(): string {
  return process.env.APP_BASE_URL ?? "http://localhost:3000";
}

export function kakaoConfig() {
  return {
    clientId: requiredEnv("KAKAO_CLIENT_ID"),
    clientSecret: requiredEnv("KAKAO_CLIENT_SECRET"),
    redirectUri:
      process.env.KAKAO_REDIRECT_URI ?? `${appBaseUrl()}/api/auth/kakao/callback`,
  };
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}
