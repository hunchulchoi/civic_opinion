"use client";

import { useState } from "react";

type Choice = "AGREE" | "DISAGREE";

export function VoteButtons({
  postId,
  initialAgree,
  initialDisagree,
}: {
  postId: string;
  initialAgree: number;
  initialDisagree: number;
}) {
  const [agree, setAgree] = useState(initialAgree);
  const [disagree, setDisagree] = useState(initialDisagree);
  const [mine, setMine] = useState<Choice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    <div>
      <div className="flex flex-wrap gap-3" role="group" aria-label="찬반 선택">
        <button
          type="button"
          onClick={() => cast("AGREE")}
          disabled={busy}
          aria-pressed={mine === "AGREE"}
          className={`flex-1 min-w-32 rounded-lg border px-4 py-4 text-center font-bold ${
            mine === "AGREE"
              ? "border-agree bg-agree text-white"
              : "border-agree text-agree bg-white"
          }`}
        >
          찬성 <span className="block text-2xl">{agree}</span>
        </button>
        <button
          type="button"
          onClick={() => cast("DISAGREE")}
          disabled={busy}
          aria-pressed={mine === "DISAGREE"}
          className={`flex-1 min-w-32 rounded-lg border px-4 py-4 text-center font-bold ${
            mine === "DISAGREE"
              ? "border-disagree bg-disagree text-white"
              : "border-disagree text-disagree bg-white"
          }`}
        >
          반대 <span className="block text-2xl">{disagree}</span>
        </button>
      </div>
      <div className="mt-3 flex items-center justify-between text-sm">
        <p className="text-muted" aria-live="polite">
          총 {agree + disagree}표{mine ? ` · 내 선택: ${mine === "AGREE" ? "찬성" : "반대"}` : ""}
        </p>
        {mine ? (
          <button type="button" onClick={revoke} className="underline text-muted">
            투표 철회
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-disagree">
          {error}{" "}
          {error.includes("로그인") ? (
            <a href={`/api/auth/kakao/start?returnTo=/posts/${postId}`} className="underline">
              카카오 로그인
            </a>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
