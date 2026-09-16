import Link from "next/link";

export function PostSearchForm({
  q,
  category,
  ageBand,
  resetHref,
}: {
  q?: string;
  category?: string;
  ageBand?: string;
  resetHref: string;
}) {
  return (
    <form action="/posts" method="get" className="flex gap-2" role="search">
      {category ? (
        <input type="hidden" name="category" value={category} />
      ) : null}
      {ageBand ? <input type="hidden" name="ageBand" value={ageBand} /> : null}
      <input
        type="search"
        name="q"
        defaultValue={q}
        placeholder="제목·본문 검색 (2자 이상)"
        aria-label="의견 검색"
        minLength={2}
        maxLength={100}
        className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
      />
      <button
        type="submit"
        className="shrink-0 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-700 active:scale-[0.98] transition-all"
      >
        검색
      </button>
      {q ? (
        <Link
          href={resetHref}
          className="shrink-0 inline-flex items-center rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-500 hover:bg-slate-50"
        >
          초기화
        </Link>
      ) : null}
    </form>
  );
}
