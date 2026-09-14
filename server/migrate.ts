import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { QueryResult, QueryResultRow } from "pg";

export interface Queryable {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<R>>;
}

const MIGRATIONS_DIR = path.resolve(process.cwd(), "migrations");
const UP_MARKER = /^\s*--\s*\+migrate\s+Up\s*$/im;
const DOWN_MARKER = /^\s*--\s*\+migrate\s+Down\s*$/im;

export interface Migration {
  version: string;
  up: string;
  down: string;
}

export async function loadMigrations(): Promise<Migration[]> {
  const files = (await readdir(MIGRATIONS_DIR))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const migrations: Migration[] = [];
  for (const file of files) {
    const raw = await readFile(path.join(MIGRATIONS_DIR, file), "utf8");
    const upMatch = raw.match(UP_MARKER);
    const downMatch = raw.match(DOWN_MARKER);
    if (!upMatch || !downMatch || downMatch.index! < upMatch.index!) {
      throw new Error(`Invalid migration file (missing Up/Down markers): ${file}`);
    }
    migrations.push({
      version: file.replace(/\.sql$/, ""),
      up: raw.slice(upMatch.index! + upMatch[0].length, downMatch.index),
      down: raw.slice(downMatch.index! + downMatch[0].length),
    });
  }
  return migrations;
}

async function ensureMigrationsTable(client: Queryable): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

export async function appliedVersions(client: Queryable): Promise<Set<string>> {
  await ensureMigrationsTable(client);
  const res = await client.query<{ version: string }>(
    "SELECT version FROM schema_migrations",
  );
  return new Set(res.rows.map((r) => r.version));
}

export async function migrateUp(client: Queryable): Promise<string[]> {
  const applied = await appliedVersions(client);
  const done: string[] = [];
  for (const m of await loadMigrations()) {
    if (applied.has(m.version)) continue;
    await client.query("BEGIN");
    try {
      await client.query(m.up);
      await client.query("INSERT INTO schema_migrations(version) VALUES ($1)", [
        m.version,
      ]);
      await client.query("COMMIT");
      done.push(m.version);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  }
  return done;
}

export async function migrateDown(
  client: Queryable,
  steps = 1,
): Promise<string[]> {
  await appliedVersions(client);
  const res = await client.query<{ version: string }>(
    "SELECT version FROM schema_migrations ORDER BY version DESC LIMIT $1",
    [steps],
  );
  const all = await loadMigrations();
  const reverted: string[] = [];
  for (const row of res.rows) {
    const m = all.find((x) => x.version === row.version);
    if (!m) throw new Error(`Missing migration file for applied ${row.version}`);
    await client.query("BEGIN");
    try {
      await client.query(m.down);
      await client.query("DELETE FROM schema_migrations WHERE version=$1", [
        m.version,
      ]);
      await client.query("COMMIT");
      reverted.push(m.version);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  }
  return reverted;
}
