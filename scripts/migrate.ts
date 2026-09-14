import { loadEnvFile } from "node:process";
import { getPool, closePool } from "../server/db";
import { appliedVersions, loadMigrations, migrateDown, migrateUp } from "../server/migrate";

try {
  loadEnvFile(".env");
} catch {
  // Compose/Portainer inject DATABASE_URL; local .env is optional.
}

async function main() {
  const command = process.argv[2] ?? "up";
  const client = await getPool().connect();
  try {
    if (command === "up") {
      const done = await migrateUp(client);
      console.log(done.length ? `applied: ${done.join(", ")}` : "up to date");
    } else if (command === "down") {
      const steps = Number(process.argv[3] ?? 1);
      const done = await migrateDown(client, steps);
      console.log(done.length ? `reverted: ${done.join(", ")}` : "nothing to revert");
    } else if (command === "status") {
      const all = await loadMigrations();
      const applied = await appliedVersions(client);
      for (const m of all) {
        console.log(`${applied.has(m.version) ? "[x]" : "[ ]"} ${m.version}`);
      }
    } else {
      throw new Error(`unknown command: ${command} (up|down|status)`);
    }
  } finally {
    client.release();
    await closePool();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
