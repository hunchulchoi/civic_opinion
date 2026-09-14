import { NextRequest } from "next/server";
import { z } from "zod";
import { getSessionUser, unauthorized } from "@/features/auth/session";
import { getPool } from "@/server/db";
import { castVote, postVoteCounts } from "@/features/votes/cast";

const voteSchema = z.object({
  choice: z.enum(["AGREE", "DISAGREE"]),
  requestId: z.string().min(8).max(128).optional(),
});

const idSchema = z.string().uuid();

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ postId: string }> },
) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const { postId } = await ctx.params;
  if (!idSchema.safeParse(postId).success) {
    return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  }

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
    const counts = await postVoteCounts(client, postId);
    const payload = {
      accepted: result.kind !== "conflict",
      currentChoice:
        result.kind === "notFound" ? null : (result as { choice?: string }).choice,
      ...counts,
      totalCount: counts.agreeCount + counts.disagreeCount,
      countedAt: new Date().toISOString(),
    };

    if (result.kind === "notFound") {
      return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    if (result.kind === "conflict") {
      return Response.json(
        { ...payload, error: "VOTE_EXISTS" },
        { status: 409 },
      );
    }
    return Response.json(payload, { status: result.kind === "created" ? 201 : 200 });
  } finally {
    client.release();
  }
}
