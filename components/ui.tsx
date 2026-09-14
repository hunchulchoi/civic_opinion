export function LoadingState({ label = "불러오는 중" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center py-16 text-center text-slate-500"
    >
      <div className="relative mb-3 flex h-10 w-10 items-center justify-center">
        <div className="absolute h-full w-full rounded-full border-2 border-slate-200" />
        <div className="absolute h-full w-full rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
      </div>
      <p className="text-sm font-semibold text-slate-600">
        <span aria-hidden="true" className="sr-only">…</span> {label}
      </p>
    </div>
  );
}

export function EmptyState({
  title,
  hint,
}: {
  title: string;
  hint?: string;
}) {
  return (
    <div
      role="status"
      className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200/80 bg-white/50 p-12 text-center"
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.75}
            d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
          />
        </svg>
      </div>
      <p className="text-base font-bold text-slate-800">{title}</p>
      {hint ? <p className="mt-1.5 text-xs sm:text-sm text-slate-500 max-w-sm leading-relaxed">{hint}</p> : null}
    </div>
  );
}

export function ErrorState({
  title = "문제가 발생했습니다",
  detail,
}: {
  title?: string;
  detail?: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-3xl border border-red-200 bg-red-50/70 p-10 text-center text-red-800"
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </div>
      <p className="text-base font-bold text-red-900">{title}</p>
      {detail ? <p className="mt-1 text-xs sm:text-sm text-red-700">{detail}</p> : null}
    </div>
  );
}

export function SessionBanner() {
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 sm:p-5 text-sm font-medium text-amber-900 shadow-sm"
    >
      <div className="flex items-center gap-2.5">
        <svg className="h-5 w-5 text-amber-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <span>세션이 만료되었거나 로그인이 필요합니다.</span>
      </div>
      <a
        href="/api/auth/kakao/start"
        className="inline-flex items-center gap-1.5 rounded-xl bg-[#FEE500] px-4 py-2 text-xs font-bold text-[#191919] shadow-sm hover:brightness-95 active:scale-95 transition-all shrink-0"
      >
        카카오로 다시 로그인
      </a>
    </div>
  );
}
