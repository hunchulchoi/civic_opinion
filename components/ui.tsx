export function LoadingState({ label = "불러오는 중" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="py-12 text-center text-muted">
      <span aria-hidden="true">…</span> {label}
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
    <div role="status" className="py-12 text-center border border-dashed border-line rounded-lg">
      <p className="font-medium">{title}</p>
      {hint ? <p className="mt-1 text-sm text-muted">{hint}</p> : null}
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
    <div role="alert" className="py-12 text-center text-disagree">
      <p className="font-medium">{title}</p>
      {detail ? <p className="mt-1 text-sm">{detail}</p> : null}
    </div>
  );
}

export function SessionBanner() {
  return (
    <div
      role="alert"
      className="rounded-lg border border-line bg-white p-4 text-sm"
    >
      세션이 만료되었거나 로그인이 필요합니다.{" "}
      <a href="/api/auth/kakao/start" className="underline font-medium">
        카카오로 다시 로그인
      </a>
    </div>
  );
}
