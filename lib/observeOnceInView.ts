/** 뷰포트에 한 번 들어오면 onInView 호출. 이미 보이면 rAF로 즉시. */
export function observeOnceInView(
  el: Element,
  onInView: () => void,
  options?: {
    threshold?: number | number[];
    rootMargin?: string;
  },
): () => void {
  let done = false;
  const fire = () => {
    if (done) return;
    done = true;
    onInView();
  };

  const visibleNow = () => {
    const r = el.getBoundingClientRect();
    const vh =
      globalThis.innerHeight ||
      (globalThis.document?.documentElement?.clientHeight ?? 0);
    const vw =
      globalThis.innerWidth ||
      (globalThis.document?.documentElement?.clientWidth ?? 0);
    return r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw;
  };

  if (visibleNow()) {
    const id = requestAnimationFrame(() => fire());
    return () => cancelAnimationFrame(id);
  }

  const io = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting) {
        fire();
        io.disconnect();
      }
    },
    {
      threshold: options?.threshold ?? 0,
      rootMargin: options?.rootMargin ?? "0px",
    },
  );
  io.observe(el);
  return () => io.disconnect();
}
