import { describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { withTestSchema } from "../helpers/dbSchema";
import { migrateUp, migrateDown } from "@/server/migrate";
import type { Client } from "pg";

const runIfDb = process.env.DATABASE_URL ? describe : describe.skip;

runIfDb("schema migration (integration)", () => {
  it("up 적용 후 users·identities·profiles와 고유 제약이 존재한다", async () => {
    await withTestSchema(async (client: Client) => {
      const applied = await migrateUp(client);
      expect(applied).toContain("0001_users_identities_profiles");

      const tables = await client.query<{ table_name: string }>(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema = current_schema()`,
      );
      const names = tables.rows.map((r) => r.table_name);
      for (const t of ["users", "identities", "profiles", "schema_migrations"]) {
        expect(names).toContain(t);
      }

      const uq = await client.query(
        `SELECT conname FROM pg_constraint
         WHERE conrelid = 'identities'::regclass AND contype = 'u'`,
      );
      expect(uq.rows.length).toBeGreaterThanOrEqual(1);
    });
  });

  it("identities(provider, provider_subject) 중복을 거부한다", async () => {
    await withTestSchema(async (client: Client) => {
      await migrateUp(client);
      const u = await client.query<{ id: string }>(
        "INSERT INTO users DEFAULT VALUES RETURNING id",
      );
      await client.query(
        "INSERT INTO identities(user_id, provider, provider_subject) VALUES ($1,'KAKAO','sub-1')",
        [u.rows[0].id],
      );
      await expect(
        client.query(
          "INSERT INTO identities(user_id, provider, provider_subject) VALUES ($1,'KAKAO','sub-1')",
          [u.rows[0].id],
        ),
      ).rejects.toThrow(/unique|duplicate/i);
    });
  });

  it("fixture 회원 6명이 로드되고 age_source 제약을 지킨다", async () => {
    await withTestSchema(async (client: Client) => {
      await migrateUp(client);
      const fixture = await readFile(
        path.resolve(process.cwd(), "tests/fixtures/001-users.sql"),
        "utf8",
      );
      await client.query(fixture);
      const res = await client.query<{ n: string }>(
        "SELECT count(*)::text AS n FROM users",
      );
      expect(res.rows[0].n).toBe("6");
      const p = await client.query<{ n: string }>(
        "SELECT count(*)::text AS n FROM profiles WHERE age_band IS NULL AND age_source='NONE'",
      );
      expect(p.rows[0].n).toBe("1");
      await expect(
        client.query(
          "INSERT INTO profiles(user_id, age_source) VALUES ($1, 'WRONG')",
          ["00000000-0000-4000-8000-000000000001"],
        ),
      ).rejects.toThrow();
    });
  });

  it("down 마이그레이션으로 롤백된다", async () => {
    await withTestSchema(async (client: Client) => {
      await migrateUp(client);
      const reverted = await migrateDown(client, 2);
      expect(reverted).toEqual([
        "0002_sessions_auth_events",
        "0001_users_identities_profiles",
      ]);
      const tables = await client.query<{ n: string }>(
        `SELECT count(*)::text AS n FROM information_schema.tables
         WHERE table_schema = current_schema() AND table_name = 'users'`,
      );
      expect(tables.rows[0].n).toBe("0");
    });
  });
});
