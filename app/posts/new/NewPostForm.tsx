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
  const [titleLen, setTitleLen] = useState(0);
  const [bodyLen, setBodyLen] = useState(0);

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
    <form onSubmit={onSubmit} className="space-y-6">
      {/* Category Select */}
      <div className="space-y-1.5">
        <label htmlFor="category" className="block text-xs sm:text-sm font-bold text-slate-700">
          정책 카테고리 <span className="text-red-500">*</span>
        </label>
        <div className="relative">
          <select
            id="category"
            name="category"
            required
            className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm font-medium text-slate-800 shadow-sm transition-all focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
          >
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>
      </div>

      {/* Title Input */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor="title" className="block text-xs sm:text-sm font-bold text-slate-700">
            의견 제목 <span className="text-red-500">*</span>
          </label>
          <span className="text-[11px] font-semibold text-slate-400">
            {titleLen} / 120자
          </span>
        </div>
        <input
          id="title"
          name="title"
          required
          minLength={2}
          maxLength={120}
          onChange={(e) => setTitleLen(e.target.value.length)}
          placeholder="예: 지하철 노인 무임승차 연령 기준 70세 상향 조정 찬반"
          className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm font-medium text-slate-900 shadow-sm transition-all placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
        />
      </div>

      {/* Body Textarea */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor="body" className="block text-xs sm:text-sm font-bold text-slate-700">
            의견 본문 <span className="text-red-500">*</span>
          </label>
          <span className="text-[11px] font-semibold text-slate-400">
            {bodyLen} / 5,000자
          </span>
        </div>
        <textarea
          id="body"
          name="body"
          required
          minLength={10}
          maxLength={5000}
          rows={8}
          onChange={(e) => setBodyLen(e.target.value.length)}
          placeholder="주요 찬반 논거와 문제의 배경, 시민들의 지혜를 모으고 싶은 핵심 쟁점을 자유롭게 기술해 주세요."
          className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-sm font-normal leading-relaxed text-slate-900 shadow-sm transition-all placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
        />
      </div>

      {/* Age Band Opt-in Checkbox Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
        <label className="flex items-start gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            name="showAgeBand"
            defaultChecked
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          <div className="flex flex-col">
            <span className="text-xs sm:text-sm font-bold text-slate-800">
              내 연령대를 의견에 표시
            </span>
            <span className="text-[11px] text-slate-500 mt-0.5">
              체크 시 게시글 상단에 &apos;작성자 30대&apos; 형태로 표시되어 연령별 관점을 공유할 수 있습니다.
            </span>
          </div>
        </label>
      </div>

      {/* Error Alert */}
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs sm:text-sm font-semibold text-red-700 flex items-center gap-2.5"
        >
          <svg className="h-5 w-5 text-red-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>{error}</span>
        </div>
      ) : null}

      {/* Submit Button */}
      <div className="flex items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={() => router.back()}
          className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
        >
          취소
        </button>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm shadow-blue-500/20 hover:bg-blue-700 active:scale-98 disabled:opacity-50 transition-all"
        >
          {busy ? (
            <>
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              <span>등록 중…</span>
            </>
          ) : (
            <span>의견 등록</span>
          )}
        </button>
      </div>
    </form>
  );
}
