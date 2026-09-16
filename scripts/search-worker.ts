import { loadEnvFile } from "node:process";
import { closePool, withTransaction } from "../server/db";
import { getSearchClient, searchConfig } from "../server/opensearch";
import { processOutboxBatch } from "../features/posts/indexSync";
import { logEvent } from "../server/log";

try {
  loadEnvFile(".env");
} catch {
  // 환경변수는 컨테이너에서 주입될 수 있다.
}

const INTERVAL_MS = Number(process.env.SEARCH_WORKER_INTERVAL_MS ?? 2000);
const BATCH_SIZE = Number(process.env.SEARCH_WORKER_BATCH_SIZE ?? 100);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function runOnce(): Promise<number> {
  const cfg = searchConfig();
  const client = getSearchClient();
  return withTransaction(async (c) => {
    const r = await processOutboxBatch(c, client, cfg.writeAlias, BATCH_SIZE);
    return r.claimed;
  });
}

async function main() {
  const once = process.argv.includes("--once");
  if (once) {
    const n = await runOnce();
    console.log(`processed batch: claimed=${n}`);
    return;
  }
  logEvent("info", "search_worker_start", {
    intervalMs: INTERVAL_MS,
    batchSize: BATCH_SIZE,
  });
  for (;;) {
    try {
      const claimed = await runOnce();
      if (claimed === 0) await sleep(INTERVAL_MS);
    } catch (err) {
      logEvent("error", "search_worker_error", {
        err: err instanceof Error ? err.message : String(err),
      });
      await sleep(INTERVAL_MS);
    }
  }
}

main()
  .catch((err) => {
    console.error(err.message ?? err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
