"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { observeOnceInView } from "@/lib/observeOnceInView";

/** 뷰포트 진입 시 data-inview. view() 미지원 브라우저에서 .bar-grow pause 해제용. */
export function InView({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return observeOnceInView(el, () => setSeen(true), { threshold: 0 });
  }, []);

  return (
    <div
      ref={ref}
      data-inview-root=""
      data-inview={seen ? "" : undefined}
      className={className}
    >
      {children}
    </div>
  );
}
