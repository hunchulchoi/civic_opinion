import type { AuthUser } from "./session";

export type SessionState =
  | { kind: "guest" }
  | { kind: "user"; user: AuthUser }
  | { kind: "unavailable" };

export async function getSessionState(
  readSession: () => Promise<AuthUser | null>,
): Promise<SessionState> {
  try {
    const user = await readSession();
    return user ? { kind: "user", user } : { kind: "guest" };
  } catch {
    return { kind: "unavailable" };
  }
}
