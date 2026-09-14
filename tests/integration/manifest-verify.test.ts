import { describe, it, expect, vi } from "vitest";
import type { Client } from "pg";
import { NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { withTestSchema } from "../helpers/dbSchema";
import { migrateUp } from "@/server/migrate";
import { buildDailyManifest } from "@/features/aggregation/manifest";

const runIfDb = process.env.DATABASE_URL ? describe : describe.skip;

let dbClient: Client;
vi.mock("@/server/db", () => ({
  query: (text: string, params?: unknown[]) => dbClient.query(text, params),
}));

import { GET as verifyGet } from "@/app/api/manifests/verify/route";

async function freshDb(fn: (client: Client) => Promise<void>) {
  await withTestSchema(async (client) => {
    dbClient = client;
    await migrateUp(client);
    for (const f of ["001-users.sql", "002-posts-votes.sql"]) {
      await client.query(
        await readFile(path.resolve(process.cwd(), "tests/fixtures", f), "utf8"),
      );
    }
    await fn(client);
  });
}

function req(day: string | null) {
  const qs = day ? `?day=${day}` : "";
  return new NextRequest(`http://localhost:3000/api/manifests/verify${qs}`);
}

runIfDb("manifest 대사·검증 (integration)", () => {
  it("대사 통과: 재계산 해시 일치 + 체인 무결 + latest=current", async () => {
    await freshDb(async (client) => {
      await buildDailyManifest(client, "2026-09-29");
      await buildDailyManifest(client, "2026-09-30");
      const res = await verifyGet(req("2026-09-30"));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.chainIntact).toBe(true);
      expect(body.latestMatchesCurrent).toBe(true);
      expect(body.versions[0].chainValid).toBe(true);
    });
  });

  it("소급 데이터 변경 → 최신 manifest와 불일치 → 수정 버전 생성으로 해소", async () => {
    await freshDb(async (client) => {
      await buildDailyManifest(client, "2026-09-30");
      await client.query(
        `INSERT INTO votes(post_id,user_id,choice)
         VALUES ('00000000-0000-4000-8000-000000000104',
                 '00000000-0000-4000-8000-000000000004','DISAGREE')`,
      );
      let res = await verifyGet(req("2026-09-30"));
      let body = await res.json();
      expect(body.latestMatchesCurrent).toBe(false);

      await buildDailyManifest(client, "2026-09-30"); // 수정 버전
      res = await verifyGet(req("2026-09-30"));
      body = await res.json();
      expect(body.versions.length).toBe(2);
      expect(body.latestMatchesCurrent).toBe(true);
      expect(body.chainIntact).toBe(true);
    });
  });

  it("manifest 없는 날 404, 잘못된 day 400", async () => {
    await freshDb(async () => {
      expect((await verifyGet(req("2026-01-01"))).status).toBe(404);
      expect((await verifyGet(req("09-30"))).status).toBe(400);
      expect((await verifyGet(req(null))).status).toBe(400);
    });
  });
});
