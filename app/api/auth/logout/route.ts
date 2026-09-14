import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  revokeSession,
  clearSessionCookie,
} from "@/features/auth/session";

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (token) await revokeSession(token);
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
