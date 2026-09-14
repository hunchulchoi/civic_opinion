import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("@/server/db", () => ({ query: vi.fn() }));
import { query } from "@/server/db";
import { GET as healthGet } from "@/app/api/health/route";

afterEach(() => vi.restoreAllMocks());

describe("GET /api/health", () => {
  it("DB 정상 → 200 ok", async () => {
    vi.mocked(query).mockResolvedValue({ rows: [] } as never);
    const res = await healthGet();
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("ok");
  });

  it("DB 실패 → 503 degraded", async () => {
    vi.mocked(query).mockRejectedValue(new Error("down"));
    const res = await healthGet();
    expect(res.status).toBe(503);
    expect((await res.json()).db).toBe("down");
  });
});
