import { query } from "@/server/db";
import { getPost } from "@/features/posts/queries";
import { z } from "zod";

const idSchema = z.string().uuid();

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ postId: string }> },
) {
  const { postId } = await ctx.params;
  if (!idSchema.safeParse(postId).success) {
    return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const post = await getPost({ query }, postId);
  if (!post) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  return Response.json({
    post: { ...post, countedAt: new Date().toISOString() },
  });
}
