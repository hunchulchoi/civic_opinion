import type { Queryable } from "@/server/migrate";
import {
  canonicalJson,
  collectDailySnapshot,
  sha256,
  type DailySnapshot,
} from "./manifest";

export interface ManifestVerification {
  day: string;
  versions: Array<{
    version: number;
    payloadHash: string;
    chainHash: string;
    payloadHashValid: boolean;
    chainValid: boolean;
  }>;
  currentPayloadHash: string;
  latestMatchesCurrent: boolean;
  chainIntact: boolean;
}

export async function verifyManifest(
  db: Queryable,
  day: string,
): Promise<ManifestVerification | null> {
  const rows = await db.query<{
    version: number;
    payload: DailySnapshot;
    payload_hash: string;
    chain_hash: string;
  }>(
    `SELECT version, payload, payload_hash, chain_hash
     FROM daily_manifests WHERE day=$1 ORDER BY version`,
    [day],
  );
  if (rows.rows.length === 0) return null;

  const prevRow = await db.query<{ chain_hash: string }>(
    `SELECT chain_hash FROM daily_manifests
     WHERE day < $1 ORDER BY day DESC, version DESC LIMIT 1`,
    [day],
  );
  let expectedPrev = prevRow.rows[0]?.chain_hash ?? "";

  const versions = rows.rows.map((r) => {
    const payloadHashValid =
      sha256(canonicalJson(r.payload)) === r.payload_hash;
    const chainValid =
      r.chain_hash === sha256(`${expectedPrev}:${r.payload_hash}`);
    expectedPrev = r.chain_hash;
    return {
      version: Number(r.version),
      payloadHash: r.payload_hash,
      chainHash: r.chain_hash,
      payloadHashValid,
      chainValid,
    };
  });

  const current = await collectDailySnapshot(db, day);
  const currentPayloadHash = sha256(canonicalJson(current));
  const latest = rows.rows[rows.rows.length - 1];

  return {
    day,
    versions,
    currentPayloadHash,
    latestMatchesCurrent: latest.payload_hash === currentPayloadHash,
    chainIntact: versions.every((v) => v.chainValid && v.payloadHashValid),
  };
}
