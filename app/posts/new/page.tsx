import { redirect } from "next/navigation";
import { getSessionUserFromCookies } from "@/features/auth/session";
import { query } from "@/server/db";
import { listCategories } from "@/features/posts/queries";
import { NewPostForm } from "./NewPostForm";

export const dynamic = "force-dynamic";

export default async function NewPostPage() {
  const user = await getSessionUserFromCookies();
  if (!user) redirect("/api/auth/kakao/start?returnTo=/posts/new");
  const categories = await listCategories({ query });
  return (
    <div>
      <h1 className="text-2xl font-bold">의견 쓰기</h1>
      <NewPostForm categories={categories} />
    </div>
  );
}
