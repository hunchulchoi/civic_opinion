import { afterEach, describe, expect, it, vi } from "vitest";
import { observeOnceInView } from "@/lib/observeOnceInView";

type IoCallback = IntersectionObserverCallback;

describe("observeOnceInView", () => {
  const originalIO = globalThis.IntersectionObserver;
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCaf = globalThis.cancelAnimationFrame;

  afterEach(() => {
    globalThis.IntersectionObserver = originalIO;
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCaf;
    vi.restoreAllMocks();
  });

  it("이미 보이면 rAF 후 한 번만 콜백한다", () => {
    const el = {
      getBoundingClientRect: () => ({
        top: 10,
        bottom: 50,
        left: 0,
        right: 100,
        width: 100,
        height: 40,
      }),
    } as unknown as Element;

    Object.defineProperty(globalThis, "innerHeight", { value: 800, configurable: true });
    Object.defineProperty(globalThis, "innerWidth", { value: 1200, configurable: true });

    const rafCbs: FrameRequestCallback[] = [];
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      rafCbs.push(cb);
      return rafCbs.length;
    }) as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = vi.fn() as typeof cancelAnimationFrame;

    const observe = vi.fn();
    globalThis.IntersectionObserver = class {
      observe = observe;
      disconnect = vi.fn();
      unobserve = vi.fn();
      takeRecords = () => [];
      root = null;
      rootMargin = "";
      thresholds = [];
      constructor(_cb: IoCallback) {}
    } as unknown as typeof IntersectionObserver;

    const onInView = vi.fn();
    const stop = observeOnceInView(el, onInView);

    expect(onInView).not.toHaveBeenCalled();
    expect(observe).not.toHaveBeenCalled();
    rafCbs[0]?.(0);
    expect(onInView).toHaveBeenCalledTimes(1);
    rafCbs[0]?.(0);
    expect(onInView).toHaveBeenCalledTimes(1);
    stop();
  });

  it("안 보이면 IntersectionObserver로 진입 시 재생한다", () => {
    const el = {
      getBoundingClientRect: () => ({
        top: 2000,
        bottom: 2100,
        left: 0,
        right: 100,
        width: 100,
        height: 100,
      }),
    } as unknown as Element;

    Object.defineProperty(globalThis, "innerHeight", { value: 800, configurable: true });
    Object.defineProperty(globalThis, "innerWidth", { value: 1200, configurable: true });

    let cb: IoCallback | undefined;
    const disconnect = vi.fn();
    globalThis.IntersectionObserver = class {
      observe = vi.fn();
      disconnect = disconnect;
      unobserve = vi.fn();
      takeRecords = () => [];
      root = null;
      rootMargin = "";
      thresholds = [];
      constructor(callback: IoCallback) {
        cb = callback;
      }
    } as unknown as typeof IntersectionObserver;

    const onInView = vi.fn();
    observeOnceInView(el, onInView);

    expect(onInView).not.toHaveBeenCalled();
    expect(cb).toBeTypeOf("function");
    cb?.(
      [
        {
          isIntersecting: true,
          intersectionRatio: 0.2,
          target: el,
        } as IntersectionObserverEntry,
      ],
      {} as IntersectionObserver,
    );
    expect(onInView).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalled();
  });
});
