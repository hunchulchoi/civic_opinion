"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function NewPostForm({
  categories,
}: {
  categories: { slug: string; name: string }[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: fd.get("title"),
          body: fd.get("body"),
          category: fd.get("category"),
          showAgeBand: fd.get("showAgeBand") === "on",
        }),
      });
      if (res.status === 201) {
        const { redirectTo } = await res.json();
        router.push(redirectTo);
        return;
      }
      if (res.status === 401) {
        router.push("/api/auth/kakao/start?returnTo=/posts/new");
        return;
      }
      const body = await res.json().catch(() => ({}));
      setError(
        body.error === "VALIDATION"
          ? "제목 2~120자, 본문 10~5000자를 확인하세요."
          : body.message ?? "등록에 실패했습니다.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4">
      <div>
        <label htmlFor="category" className="block text-sm font-medium">
          카테고리
        </label>
        <select
          id="category"
          name="category"
          required
          className="mt-1 w-full rounded-md border border-line bg-white px-3 py-2"
        >
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="title" className="block text-sm font-medium">
          제목 <span className="text-muted">(2~120자)</span>
        </label>
        <input
          id="title"
          name="title"
          required
          minLength={2}
          maxLength={120}
          className="mt-1 w-full rounded-md border border-line px-3 py-2"
        />
      </div>
      <div>
        <label htmlFor="body" className="block text-sm font-medium">
          본문 <span className="text-muted">(10~5000자)</span>
        </label>
        <textarea
          id="body"
          name="body"
          required
          minLength={10}
          maxLength={5000}
          rows={10}
          className="mt-1 w-full rounded-md border border-line px-3 py-2"
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="showAgeBand" />
        내 연령대를 의견에 표시
      </label>
      {error ? (
        <p role="alert" className="text-sm text-disagree">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="rounded-md bg-accent px-4 py-2 text-white disabled:opacity-50"
      >
        {busy ? "등록 중…" : "의견 등록"}
      </button>
    </form>
  );
}
