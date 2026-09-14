import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { GET as meGet } from "@/app/api/me/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";

describe("인증 가드", () => {
  it("GET /api/me: 세션 없으면 401", async () => {
    const res = await meGet(new NextRequest("http://localhost:3000/api/me"));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("POST /api/auth/logout: 세션 없어도 ok이며 쿠키를 비운다", async () => {
    const res = await logoutPost(
      new NextRequest("http://localhost:3000/api/auth/logout", { method: "POST" }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
    expect(res.cookies.get("co_session")?.value).toBe("");
  });
});
