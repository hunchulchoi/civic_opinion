import type { KakaoProfile } from "./kakao";

export interface LoginContext {
  requestId: string;
}

export interface LoginResult {
  redirectTo?: string;
}

export async function completeLogin(
  profile: KakaoProfile,
  ctx: LoginContext,
): Promise<LoginResult> {
  void profile;
  void ctx;
  return {};
}
