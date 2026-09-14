import { describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { withTestSchema } from "../helpers/dbSchema";
import { migrateUp } from "@/server/migrate";

const runIfDb = process.env.DATABASE_URL ? describe : describe.skip;

const P1 = "00000000-0000-4000-8000-000000000101";
const U1 = "00000000-0000-4000-8000-000000000001";
const U2 = "00000000-0000-4000-8000-000000000002";

runIfDb("votes·vote_events 스키마 (integration)", () => {
  it("UNIQUE(post_id,user_id)로 계정당 1표를 강제한다", async () => {
    await withTestSchema(async (client) => {
      await migrateUp(client);
      for (const f of ["001-users.sql", "002-posts-votes.sql"]) {
        await client.query(
          await readFile(path.resolve(process.cwd(), "tests/fixtures", f), "utf8"),
        );
      }
      await expect(
        client.query(
          "INSERT INTO votes(post_id, user_id, choice) VALUES ($1,$2,'AGREE')",
          [P1, U1],
        ),
      ).resolves.toBeTruthy();
      await expect(
        client.query(
          "INSERT INTO votes(post_id, user_id, choice) VALUES ($1,$2,'DISAGREE')",
          [P1, U1],
        ),
      ).rejects.toThrow(/unique|duplicate/i);
    });
  });

  it("선택값·상태·action CHECK 제약을 강제한다", async () => {
    await withTestSchema(async (client) => {
      await migrateUp(client);
      for (const f of ["001-users.sql", "002-posts-votes.sql"]) {
        await client.query(
          await readFile(path.resolve(process.cwd(), "tests/fixtures", f), "utf8"),
        );
      }
      await expect(
        client.query(
          "INSERT INTO votes(post_id, user_id, choice) VALUES ($1,$2,'MAYBE')",
          [P1, U2],
        ),
      ).rejects.toThrow();
      await expect(
        client.query(
          `INSERT INTO vote_events(vote_id, post_id, user_id, action)
             SELECT id, post_id, user_id, 'HACK' FROM votes LIMIT 1`,
        ),
      ).rejects.toThrow();
    });
  });

  it("vote_events.request_id 고유키로 멱등 재전송을 차단한다", async () => {
    await withTestSchema(async (client) => {
      await migrateUp(client);
      for (const f of ["001-users.sql", "002-posts-votes.sql"]) {
        await client.query(
          await readFile(path.resolve(process.cwd(), "tests/fixtures", f), "utf8"),
        );
      }
      const v = await client.query<{ id: string; post_id: string; user_id: string }>(
        "SELECT id, post_id, user_id FROM votes LIMIT 1",
      );
      const row = v.rows[0];
      await client.query(
        "INSERT INTO vote_events(vote_id, post_id, user_id, action, request_id) VALUES ($1,$2,$3,'CAST','req-1')",
        [row.id, row.post_id, row.user_id],
      );
      await expect(
        client.query(
          "INSERT INTO vote_events(vote_id, post_id, user_id, action, request_id) VALUES ($1,$2,$3,'CAST','req-1')",
          [row.id, row.post_id, row.user_id],
        ),
      ).rejects.toThrow(/unique|duplicate/i);
    });
  });

  it("집계 인덱스 idx_votes_post_status_choice가 존재한다", async () => {
    await withTestSchema(async (client) => {
      await migrateUp(client);
      const idx = await client.query<{ n: string }>(
        `SELECT count(*)::text AS n FROM pg_indexes
         WHERE schemaname = current_schema()
           AND indexname = 'idx_votes_post_status_choice'`,
      );
      expect(idx.rows[0].n).toBe("1");
    });
  });
});
