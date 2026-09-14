import type { Queryable } from "@/server/migrate";

export type VoteChoice = "AGREE" | "DISAGREE";

export type CastResult =
  | { kind: "created"; voteId: string; choice: VoteChoice }
  | { kind: "replay"; voteId: string; choice: VoteChoice }
  | { kind: "same"; voteId: string; choice: VoteChoice }
  | { kind: "conflict"; choice: VoteChoice }
  | { kind: "notFound" };

export async function castVote(
  db: Queryable,
  input: {
    postId: string;
    userId: string;
    choice: VoteChoice;
    requestId?: string;
  },
): Promise<CastResult> {
  const { postId, userId, choice, requestId } = input;
  await db.query("BEGIN");
  try {
    if (requestId) {
      const replay = await db.query<{ vote_id: string; choice: VoteChoice }>(
        `SELECT e.vote_id, v.choice
           FROM vote_events e JOIN votes v ON v.id = e.vote_id
          WHERE e.request_id = $1`,
        [requestId],
      );
      if (replay.rows[0]) {
        await db.query("COMMIT");
        return {
          kind: "replay",
          voteId: replay.rows[0].vote_id,
          choice: replay.rows[0].choice,
        };
      }
    }

    const post = await db.query<{ status: string }>(
      "SELECT status FROM posts WHERE id = $1",
      [postId],
    );
    if (post.rows[0]?.status !== "PUBLISHED") {
      await db.query("ROLLBACK");
      return { kind: "notFound" };
    }

    const inserted = await db.query<{ id: string }>(
      `INSERT INTO votes(post_id, user_id, choice)
       VALUES ($1,$2,$3)
       ON CONFLICT (post_id, user_id) DO NOTHING
       RETURNING id`,
      [postId, userId, choice],
    );

    if (inserted.rows[0]) {
      const voteId = inserted.rows[0].id;
      try {
        await db.query(
          `INSERT INTO vote_events(vote_id, post_id, user_id, action, after_choice, request_id)
           VALUES ($1,$2,$3,'CAST',$4,$5)`,
          [voteId, postId, userId, choice, requestId ?? null],
        );
      } catch (err) {
        if (isUniqueViolation(err)) {
          await db.query("ROLLBACK");
          return replayByRequestId(db, requestId!);
        }
        throw err;
      }
      await db.query("COMMIT");
      return { kind: "created", voteId, choice };
    }

    const existing = await db.query<{
      id: string;
      choice: VoteChoice;
      status: string;
    }>(
      "SELECT id, choice, status FROM votes WHERE post_id=$1 AND user_id=$2",
      [postId, userId],
    );
    const row = existing.rows[0];
    if (!row) {
      await db.query("COMMIT");
      return { kind: "notFound" };
    }
    if (row.status === "REVOKED") {
      try {
        await db.query(
          "UPDATE votes SET status='ACTIVE', choice=$1, updated_at=now() WHERE id=$2",
          [choice, row.id],
        );
        await db.query(
          `INSERT INTO vote_events(vote_id, post_id, user_id, action, before_choice, after_choice, request_id)
           VALUES ($1,$2,$3,'RESTORE',NULL,$4,$5)`,
          [row.id, postId, userId, choice, requestId ?? null],
        );
      } catch (err) {
        if (isUniqueViolation(err)) {
          await db.query("ROLLBACK");
          return replayByRequestId(db, requestId!);
        }
        throw err;
      }
      await db.query("COMMIT");
      return { kind: "created", voteId: row.id, choice };
    }
    await db.query("COMMIT");
    return row.choice === choice
      ? { kind: "same", voteId: row.id, choice: row.choice }
      : { kind: "conflict", choice: row.choice };
  } catch (err) {
    try {
      await db.query("ROLLBACK");
    } catch {
      /* noop */
    }
    throw err;
  }
}

async function replayByRequestId(
  db: Queryable,
  requestId: string,
): Promise<CastResult> {
  const res = await db.query<{ vote_id: string; choice: VoteChoice }>(
    `SELECT e.vote_id, v.choice
       FROM vote_events e JOIN votes v ON v.id = e.vote_id
      WHERE e.request_id = $1`,
    [requestId],
  );
  const row = res.rows[0];
  return row
    ? { kind: "replay", voteId: row.vote_id, choice: row.choice }
    : { kind: "notFound" };
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === "23505"
  );
}

export async function postVoteCounts(
  db: Queryable,
  postId: string,
): Promise<{ agreeCount: number; disagreeCount: number }> {
  const res = await db.query<{ agree_count: number; disagree_count: number }>(
    `SELECT count(*) FILTER (WHERE choice='AGREE')::int AS agree_count,
            count(*) FILTER (WHERE choice='DISAGREE')::int AS disagree_count
       FROM votes WHERE post_id=$1 AND status='ACTIVE'`,
    [postId],
  );
  return {
    agreeCount: res.rows[0]?.agree_count ?? 0,
    disagreeCount: res.rows[0]?.disagree_count ?? 0,
  };
}
