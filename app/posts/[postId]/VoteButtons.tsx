"use client";

import { useState } from "react";

type Choice = "AGREE" | "DISAGREE";

export function VoteButtons({
  postId,
  initialAgree,
  initialDisagree,
  canVote = true,
  authUnavailable = false,
}: {
  postId: string;
  initialAgree: number;
  initialDisagree: number;
  canVote?: boolean;
  authUnavailable?: boolean;
}) {
  const [agree, setAgree] = useState(initialAgree);
  const [disagree, setDisagree] = useState(initialDisagree);
  const [mine, setMine] = useState<Choice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const total = agree + disagree;
  const agreePercent = total > 0 ? Math.round((agree / total) * 100) : 50;
  const disagreePercent = total > 0 ? 100 - agreePercent : 50;

  async function send(method: string, payload?: object) {
    const res = await fetch(`/api/posts/${postId}/votes`, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload ?? {}),
    });
    return res;
  }

  async function apply(res: Response) {
    const body = await res.json().catch(() => ({}));
    if (res.status === 401) {
      setError("로그인이 필요합니다.");
      return;
    }
    if (res.status === 429) {
      setError("요청이 너무 빠릅니다. 잠시 후 다시 시도하세요.");
      return;
    }
    if (typeof body.agreeCount === "number") {
      setAgree(body.agreeCount);
      setDisagree(body.disagreeCount);
    }
    if (res.status === 409) {
      setError("이미 다른 선택으로 투표했습니다. 반대편 버튼으로 변경하세요.");
      return;
    }
    if (!res.ok) {
      setError("처리에 실패했습니다.");
      return;
    }
    setMine(body.currentChoice ?? null);
    setError(null);
  }

  async function cast(choice: Choice) {
    if (busy) return;
    setBusy(true);
    try {
      const requestId = crypto.randomUUID();
      const res = mine
        ? await send("PATCH", { choice, requestId })
        : await send("POST", { choice, requestId });
      if (res.status === 409) {
        await apply(await send("PATCH", { choice, requestId }));
        return;
      }
      await apply(res);
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    if (busy) return;
    setBusy(true);
    try {
      await apply(await send("DELETE", { requestId: crypto.randomUUID() }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Visual Live Ratio Bar */}
      {total > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-blue-600">찬성 {agreePercent}%</span>
            <span className="text-slate-400">총 {total}표</span>
            <span className="text-red-600">반대 {disagreePercent}%</span>
          </div>
          <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-200 p-0.5 flex gap-1">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all duration-500 shadow-sm"
              style={{ width: `${agreePercent}%` }}
            />
            <div
              className="h-full rounded-full bg-gradient-to-r from-red-500 to-red-600 transition-all duration-500 shadow-sm"
              style={{ width: `${disagreePercent}%` }}
            />
          </div>
        </div>
      ) : null}

      {/* Primary Vote Buttons */}
      {canVote ? (
      <div className="flex flex-wrap gap-4 max-[390px]:flex-col" role="group" aria-label="찬반 선택">
        <button
          type="button"
          onClick={() => cast("AGREE")}
          disabled={busy}
          aria-pressed={mine === "AGREE"}
          className={`flex-1 min-w-36 rounded-2xl border-2 px-5 py-5 text-center font-bold transition-all shadow-sm active:scale-98 ${
            mine === "AGREE"
              ? "border-blue-600 bg-blue-600 text-white shadow-md shadow-blue-500/25 scale-102"
              : "border-blue-200 bg-white text-blue-700 hover:bg-blue-50/70 hover:border-blue-400"
          }`}
        >
          <div className="flex items-center justify-center gap-1.5 text-sm font-extrabold mb-1">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            찬성
          </div>
          <span className="block text-3xl font-black tracking-tight">{agree}</span>
          <span className={`text-[11px] font-semibold mt-1 block ${mine === "AGREE" ? "text-blue-100" : "text-blue-500"}`}>
            {total > 0 ? `${agreePercent}% 지지` : "첫 찬성 투표"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => cast("DISAGREE")}
          disabled={busy}
          aria-pressed={mine === "DISAGREE"}
          className={`flex-1 min-w-36 rounded-2xl border-2 px-5 py-5 text-center font-bold transition-all shadow-sm active:scale-98 ${
            mine === "DISAGREE"
              ? "border-red-600 bg-red-600 text-white shadow-md shadow-red-500/25 scale-102"
              : "border-red-200 bg-white text-red-700 hover:bg-red-50/70 hover:border-red-400"
          }`}
        >
          <div className="flex items-center justify-center gap-1.5 text-sm font-extrabold mb-1">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
            반대
          </div>
          <span className="block text-3xl font-black tracking-tight">{disagree}</span>
          <span className={`text-[11px] font-semibold mt-1 block ${mine === "DISAGREE" ? "text-red-100" : "text-red-500"}`}>
            {total > 0 ? `${disagreePercent}% 반대` : "첫 반대 투표"}
          </span>
        </button>
      </div>
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center">
          <p className="text-sm font-bold text-amber-900">
            {authUnavailable ? "로그인 상태를 확인할 수 없습니다." : "투표하려면 카카오 로그인이 필요합니다."}
          </p>
          <p className="mt-1 text-xs text-amber-800">
            {authUnavailable ? "잠시 후 다시 시도해 주세요." : "로그인 후 찬성 또는 반대 의견을 남길 수 있습니다."}
          </p>
          {!authUnavailable ? (
            <a
              href={`/api/auth/kakao/start?returnTo=/posts/${postId}`}
              className="mt-3 inline-flex rounded-lg bg-[#FEE500] px-3 py-2 text-xs font-bold text-[#191919] hover:brightness-95"
            >
              카카오 로그인
            </a>
          ) : null}
        </div>
      )}

      {/* Participation and Revoke Info */}
      <div className="flex items-center justify-between text-xs sm:text-sm pt-1">
        <p className="text-slate-500 font-medium" aria-live="polite">
          총 {total}표
          {mine ? (
            <span className="font-bold text-slate-900 ml-1.5">
              · 내 선택: <span className={mine === "AGREE" ? "text-blue-600" : "text-red-600"}>{mine === "AGREE" ? "찬성" : "반대"}</span>
            </span>
          ) : null}
        </p>

        {mine ? (
          <button
            type="button"
            onClick={revoke}
            disabled={busy}
            className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
          >
            투표 철회
          </button>
        ) : null}
      </div>

      {/* Error / Auth Toast */}
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs sm:text-sm font-semibold text-red-700 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <svg className="h-4 w-4 text-red-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span>{error}</span>
          </div>
          {error.includes("로그인") ? (
            <a
              href={`/api/auth/kakao/start?returnTo=/posts/${postId}`}
              className="inline-flex items-center gap-1 rounded-lg bg-[#FEE500] px-3 py-1 text-xs font-bold text-[#191919] hover:brightness-95 shrink-0"
            >
              카카오 로그인
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
