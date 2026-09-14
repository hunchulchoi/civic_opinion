import { describe, it, expect, vi } from "vitest";
import type { Client } from "pg";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { withTestSchema } from "../helpers/dbSchema";
import { migrateUp } from "@/server/migrate";
import {
  buildDailyManifest,
  canonicalJson,
  sha256,
} from "@/features/aggregation/manifest";

const runIfDb = process.env.DATABASE_URL ? describe : describe.skip;

let dbClient: Client;
vi.mock("@/server/db", () => ({
  query: (text: string, params?: unknown[]) => dbClient.query(text, params),
}));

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

describe("canonicalJson·sha256 (unit)", () => {
  it("키 순서 무관 동일 출력", () => {
    const a = canonicalJson({ b: 1, a: { d: 4, c: 3 } });
    const b = canonicalJson({ a: { c: 3, d: 4 }, b: 1 });
    expect(a).toBe(b);
    expect(sha256(a)).toMatch(/^[0-9a-f]{64}$/);
  });
});

runIfDb("일별 manifest·해시 체인 (integration)", () => {
  it("동일 데이터 재생성 → 동일 payload_hash, version 증가", async () => {
    await freshDb(async (client) => {
      const m1 = await buildDailyManifest(client, "2026-09-30");
      const m2 = await buildDailyManifest(client, "2026-09-30");
      expect(m1.payloadHash).toBe(m2.payloadHash);
      expect(m1.version).toBe(1);
      expect(m2.version).toBe(2);
      expect(m2.payload.posts.find((p) => p.postId.endsWith("0101"))!.totalCount).toBe(3);
    });
  });

  it("데이터 변경 → payload_hash 변경, 체인은 prev 연결", async () => {
    await freshDb(async (client) => {
      const d1 = await buildDailyManifest(client, "2026-09-29");
      expect(d1.prevHash).toBeNull();

      await client.query(
        `INSERT INTO votes(post_id,user_id,choice)
         VALUES ('00000000-0000-4000-8000-000000000104',
                 '00000000-0000-4000-8000-000000000003','AGREE')`,
      );
      const d2 = await buildDailyManifest(client, "2026-09-30");
      expect(d2.payloadHash).not.toBe(d1.payloadHash);
      expect(d2.prevHash).toBe(d1.chainHash);
      expect(d2.chainHash).toBe(sha256(`${d1.chainHash}:${d2.payloadHash}`));
    });
  });

  it("payload 재계산으로 무결성 검증 가능", async () => {
    await freshDb(async (client) => {
      const m = await buildDailyManifest(client, "2026-10-01");
      const row = await client.query<{ payload: unknown; payload_hash: string }>(
        "SELECT payload, payload_hash FROM daily_manifests WHERE id=$1",
        [m.id],
      );
      expect(sha256(canonicalJson(row.rows[0].payload))).toBe(
        row.rows[0].payload_hash,
      );
    });
  });
});
