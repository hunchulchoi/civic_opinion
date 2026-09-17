"use client";

import { useEffect, useRef, useState } from "react";
import { observeOnceInView } from "@/lib/observeOnceInView";

const DURATION_MS = 900;

export function AnimatedNumber({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  // SSR·하이드레이션 실패 시에도 최종값 표시. 클라이언트에서만 0→value 카운트업.
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(value);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    let started = false;
    setLive(true);
    setN(0);
    const start = () => {
      if (started) return;
      started = true;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        raf = requestAnimationFrame(() => setN(value));
        return;
      }
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / DURATION_MS);
        setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const stop = observeOnceInView(el, start, { threshold: 0 });
    return () => {
      stop();
      cancelAnimationFrame(raf);
    };
  }, [value]);

  return (
    <span ref={ref} className={className} suppressHydrationWarning>
      {(live ? n : value).toLocaleString()}
    </span>
  );
}
