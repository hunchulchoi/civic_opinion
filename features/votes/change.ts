import type { Queryable } from "@/server/migrate";
import type { VoteChoice } from "./cast";

export type ChangeResult =
  | { kind: "changed"; choice: VoteChoice }
  | { kind: "same"; choice: VoteChoice }
  | { kind: "replay"; choice: VoteChoice }
  | { kind: "none" }
  | { kind: "forbidden" };

export function voteChangeAllowed(): boolean {
  return process.env.VOTE_CHANGE_ALLOWED !== "false";
}

export function voteRevokeAllowed(): boolean {
  return process.env.VOTE_REVOKE_ALLOWED !== "false";
}

export async function changeVote(
  db: Queryable,
  input: {
    postId: string;
    userId: string;
    choice: VoteChoice;
    requestId?: string;
  },
): Promise<ChangeResult> {
  if (!voteChangeAllowed()) return { kind: "forbidden" };
  const { postId, userId, choice, requestId } = input;
  await db.query("BEGIN");
  try {
    if (requestId) {
      const replay = await db.query<{ after_choice: VoteChoice }>(
        "SELECT after_choice FROM vote_events WHERE request_id=$1",
        [requestId],
      );
      if (replay.rows[0]) {
        await db.query("COMMIT");
        return { kind: "replay", choice: replay.rows[0].after_choice };
      }
    }
    const res = await db.query<{ id: string; choice: VoteChoice; status: string }>(
      "SELECT id, choice, status FROM votes WHERE post_id=$1 AND user_id=$2 FOR UPDATE",
      [postId, userId],
    );
    const row = res.rows[0];
    if (!row || row.status !== "ACTIVE") {
      await db.query("COMMIT");
      return { kind: "none" };
    }
    if (row.choice === choice) {
      await db.query("COMMIT");
      return { kind: "same", choice };
    }
    await db.query(
      "UPDATE votes SET choice=$1, updated_at=now() WHERE id=$2",
      [choice, row.id],
    );
    await db.query(
      `INSERT INTO vote_events(vote_id, post_id, user_id, action, before_choice, after_choice, request_id)
       VALUES ($1,$2,$3,'CHANGE',$4,$5,$6)`,
      [row.id, postId, userId, row.choice, choice, requestId ?? null],
    );
    await db.query("COMMIT");
    return { kind: "changed", choice };
  } catch (err) {
    try {
      await db.query("ROLLBACK");
    } catch {
      /* noop */
    }
    throw err;
  }
}

export type RevokeResult =
  | { kind: "revoked" }
  | { kind: "replay" }
  | { kind: "none" }
  | { kind: "forbidden" };

export async function revokeVote(
  db: Queryable,
  input: { postId: string; userId: string; requestId?: string },
): Promise<RevokeResult> {
  if (!voteRevokeAllowed()) return { kind: "forbidden" };
  const { postId, userId, requestId } = input;
  await db.query("BEGIN");
  try {
    if (requestId) {
      const replay = await db.query(
        "SELECT 1 FROM vote_events WHERE request_id=$1",
        [requestId],
      );
      if (replay.rows[0]) {
        await db.query("COMMIT");
        return { kind: "replay" };
      }
    }
    const res = await db.query<{ id: string; choice: VoteChoice; status: string }>(
      "SELECT id, choice, status FROM votes WHERE post_id=$1 AND user_id=$2 FOR UPDATE",
      [postId, userId],
    );
    const row = res.rows[0];
    if (!row || row.status !== "ACTIVE") {
      await db.query("COMMIT");
      return { kind: "none" };
    }
    await db.query(
      "UPDATE votes SET status='REVOKED', updated_at=now() WHERE id=$1",
      [row.id],
    );
    await db.query(
      `INSERT INTO vote_events(vote_id, post_id, user_id, action, before_choice, request_id)
       VALUES ($1,$2,$3,'REVOKE',$4,$5)`,
      [row.id, postId, userId, row.choice, requestId ?? null],
    );
    await db.query("COMMIT");
    return { kind: "revoked" };
  } catch (err) {
    try {
      await db.query("ROLLBACK");
    } catch {
      /* noop */
    }
    throw err;
  }
}
