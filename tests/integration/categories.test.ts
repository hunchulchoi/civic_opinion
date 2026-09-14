import { describe, it, expect, vi } from "vitest";
import type { Client } from "pg";
import { withTestSchema } from "../helpers/dbSchema";
import { migrateUp } from "@/server/migrate";

const runIfDb = process.env.DATABASE_URL ? describe : describe.skip;

let dbClient: Client;

vi.mock("@/server/db", () => ({
  query: (text: string, params?: unknown[]) => dbClient.query(text, params),
  withTransaction: async (fn: (c: Client) => Promise<unknown>) => {
    await dbClient.query("BEGIN");
    try {
      const r = await fn(dbClient);
      await dbClient.query("COMMIT");
      return r;
    } catch (e) {
      await dbClient.query("ROLLBACK");
      throw e;
    }
  },
  getPool: () => ({ connect: async () => dbClient }),
  closePool: async () => {},
}));

import { GET as categoriesGet } from "@/app/api/categories/route";

runIfDb("categories (integration)", () => {
  it("seed 4개 카테고리가 ACTIVE로 로드되고 정렬된다", async () => {
    await withTestSchema(async (client) => {
      dbClient = client;
      await migrateUp(client);
      const res = await categoriesGet();
      const body = await res.json();
      expect(body.categories.map((c: { slug: string }) => c.slug)).toEqual([
        "election",
        "realestate",
        "welfare",
        "local",
      ]);
    });
  });

  it("slug 중복을 거부하고 비활성은 API에서 제외한다", async () => {
    await withTestSchema(async (client) => {
      dbClient = client;
      await migrateUp(client);

      await expect(
        client.query("INSERT INTO categories(slug, name) VALUES ('election','중복')"),
      ).rejects.toThrow(/unique|duplicate/i);

      await client.query(
        "UPDATE categories SET status='INACTIVE' WHERE slug='local'",
      );
      const res = await categoriesGet();
      const body = await res.json();
      expect(body.categories).toHaveLength(3);
      expect(
        body.categories.find((c: { slug: string }) => c.slug === "local"),
      ).toBeUndefined();
    });
  });
});
