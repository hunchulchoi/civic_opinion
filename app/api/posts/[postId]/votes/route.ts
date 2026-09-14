import { NextRequest } from "next/server";
import { z } from "zod";
import { getSessionUser, unauthorized } from "@/features/auth/session";
import { getPool } from "@/server/db";
import { castVote, postVoteCounts } from "@/features/votes/cast";
import { changeVote, revokeVote } from "@/features/votes/change";
import type { Queryable } from "@/server/migrate";

const voteSchema = z.object({
  choice: z.enum(["AGREE", "DISAGREE"]),
  requestId: z.string().min(8).max(128).optional(),
});

const revokeSchema = z.object({
  requestId: z.string().min(8).max(128).optional(),
});

const idSchema = z.string().uuid();

async function payloadFor(
  db: Queryable,
  postId: string,
  currentChoice: string | null,
) {
  const counts = await postVoteCounts(db, postId);
  return {
    ...counts,
    totalCount: counts.agreeCount + counts.disagreeCount,
    currentChoice,
    countedAt: new Date().toISOString(),
  };
}

async function parsePostId(ctx: { params: Promise<{ postId: string }> }) {
  const { postId } = await ctx.params;
  return idSchema.safeParse(postId).success ? postId : null;
}

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ postId: string }> },
) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const postId = await parsePostId(ctx);
  if (!postId) return Response.json({ error: "NOT_FOUND" }, { status: 404 });

  const parsed = voteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: "VALIDATION", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const client = await getPool().connect();
  try {
    const result = await castVote(client, {
      postId,
      userId: user.userId,
      choice: parsed.data.choice,
      requestId: parsed.data.requestId,
    });
    if (result.kind === "notFound") {
      return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    const body = {
      accepted: result.kind !== "conflict",
      ...(await payloadFor(client, postId, result.choice)),
    };
    if (result.kind === "conflict") {
      return Response.json({ ...body, error: "VOTE_EXISTS" }, { status: 409 });
    }
    return Response.json(body, { status: result.kind === "created" ? 201 : 200 });
  } finally {
    client.release();
  }
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ postId: string }> },
) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const postId = await parsePostId(ctx);
  if (!postId) return Response.json({ error: "NOT_FOUND" }, { status: 404 });

  const parsed = voteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: "VALIDATION", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const client = await getPool().connect();
  try {
    const result = await changeVote(client, {
      postId,
      userId: user.userId,
      choice: parsed.data.choice,
      requestId: parsed.data.requestId,
    });
    if (result.kind === "forbidden") {
      return Response.json({ error: "VOTE_IMMUTABLE" }, { status: 403 });
    }
    if (result.kind === "none") {
      return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    const body = {
      accepted: true,
      ...(await payloadFor(client, postId, result.choice)),
    };
    return Response.json(body, { status: 200 });
  } finally {
    client.release();
  }
}

export async function DELETE(
  req: NextRequest,
  ctx: { params: Promise<{ postId: string }> },
) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const postId = await parsePostId(ctx);
  if (!postId) return Response.json({ error: "NOT_FOUND" }, { status: 404 });

  const raw = await req.json().catch(() => ({}));
  const parsed = revokeSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    return Response.json({ error: "VALIDATION" }, { status: 400 });
  }

  const client = await getPool().connect();
  try {
    const result = await revokeVote(client, {
      postId,
      userId: user.userId,
      requestId: parsed.data.requestId,
    });
    if (result.kind === "forbidden") {
      return Response.json({ error: "REVOKE_FORBIDDEN" }, { status: 403 });
    }
    if (result.kind === "none") {
      return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    const body = {
      accepted: true,
      ...(await payloadFor(client, postId, null)),
    };
    return Response.json(body, { status: 200 });
  } finally {
    client.release();
  }
}
