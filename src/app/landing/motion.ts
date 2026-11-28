import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

const reducedQuery = "(prefers-reduced-motion: reduce)";
const finePointerQuery = "(hover: hover) and (pointer: fine)";

function subscribeMedia(query: string) {
  return (callback: () => void) => {
    const media = matchMedia(query);
    media.addEventListener("change", callback);
    return () => media.removeEventListener("change", callback);
  };
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeMedia(reducedQuery),
    () => matchMedia(reducedQuery).matches,
    () => false
  );
}

export function useFinePointer(): boolean {
  return useSyncExternalStore(
    subscribeMedia(finePointerQuery),
    () => matchMedia(finePointerQuery).matches,
    () => false
  );
}

export function clamp01(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

/**
 * Tracks normalized scroll progress [0..1] for a container element.
 * Calls `onProgress` inside requestAnimationFrame without forcing React renders.
 */
export function useScrollProgress(
  ref: RefObject<HTMLElement | null>,
  onProgress: (progress: number) => void,
  options?: { startOffset?: number; endOffset?: number }
) {
  const startOffset = options?.startOffset ?? 0.85;
  const endOffset = options?.endOffset ?? 0.2;
  const callbackRef = useRef(onProgress);
  callbackRef.current = onProgress;

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const reduced = matchMedia(reducedQuery);
    let raf = 0;

    function measure() {
      raf = 0;
      if (!element) return;
      if (reduced.matches) {
        callbackRef.current(1);
        return;
      }
      const rect = element.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const start = vh * startOffset;
      const end = vh * endOffset - rect.height;
      const span = start - end;
      const progress = span > 0 ? clamp01((start - rect.top) / span) : 1;
      callbackRef.current(progress);
    }

    function schedule() {
      if (!raf) raf = requestAnimationFrame(measure);
    }

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    reduced.addEventListener("change", schedule);
    measure();

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reduced.removeEventListener("change", schedule);
      cancelAnimationFrame(raf);
    };
  }, [ref, startOffset, endOffset]);
}

/**
 * Fires once when an element enters the viewport.
 */
export function useInViewOnce(ref: RefObject<HTMLElement | null>, threshold = 0.2): boolean {
  const reduced = useReducedMotion();
  const [visible, setVisible] = useState(reduced);

  useEffect(() => {
    if (reduced) {
      setVisible(true);
      return;
    }
    const element = ref.current;
    if (!element || visible) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold, rootMargin: "0px 0px -48px 0px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, threshold, reduced, visible]);

  return visible;
}

/**
 * Smoothly rolls a numeric value up when visible (respecting prefers-reduced-motion).
 */
export function useNumberRoll(target: number, active: boolean, duration = 680): number {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(reduced ? target : 0);
  const previousRef = useRef(reduced ? target : 0);

  useEffect(() => {
    if (reduced || !active) {
      setValue(target);
      previousRef.current = target;
      return;
    }
    const from = previousRef.current;
    if (from === target) return;
    let raf = 0;
    const start = performance.now();

    function step(now: number) {
      const t = clamp01((now - start) / duration);
      // Cubic ease-out matching --ease-out feel
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (target - from) * eased);
      setValue(next);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        previousRef.current = target;
      }
    }

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, active, duration, reduced]);

  return value;
}

/**
 * Magnetic pointer pull with damped spring return.
 * Applies transform directly on the element (GPU-only, zero parent CSS var recalc).
 */
export function useMagnetic<T extends HTMLElement>(strength = 0.22, maxOffset = 8) {
  const ref = useRef<T | null>(null);
  const reduced = useReducedMotion();
  const fine = useFinePointer();

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced || !fine) return;

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let velX = 0;
    let velY = 0;
    let raf = 0;

    function tick() {
      const stiffness = 0.16;
      const damping = 0.72;
      velX = (velX + (targetX - curX) * stiffness) * damping;
      velY = (velY + (targetY - curY) * stiffness) * damping;
      curX += velX;
      curY += velY;

      if (Math.abs(curX) < 0.05 && Math.abs(curY) < 0.05 && Math.abs(velX) < 0.05 && Math.abs(velY) < 0.05 && targetX === 0 && targetY === 0) {
        el!.style.transform = "";
        raf = 0;
        return;
      }
      el!.style.transform = `translate3d(${curX.toFixed(2)}px, ${curY.toFixed(2)}px, 0)`;
      raf = requestAnimationFrame(tick);
    }

    function start() {
      if (!raf) raf = requestAnimationFrame(tick);
    }

    function onMove(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      const rect = el!.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      targetX = Math.max(-maxOffset, Math.min(maxOffset, dx * strength));
      targetY = Math.max(-maxOffset, Math.min(maxOffset, dy * strength));
      start();
    }

    function onLeave() {
      targetX = 0;
      targetY = 0;
      start();
    }

    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerleave", onLeave, { passive: true });
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(raf);
      el.style.transform = "";
    };
  }, [strength, maxOffset, reduced, fine]);

  return ref;
}

/**
 * Updates a dedicated highlight overlay's transform directly on pointer move
 * without mutating CSS custom properties on a parent container.
 */
export function useCursorSpotlight(
  containerRef: RefObject<HTMLElement | null>,
  glowRef: RefObject<HTMLElement | null>
) {
  const reduced = useReducedMotion();
  const fine = useFinePointer();

  useEffect(() => {
    const container = containerRef.current;
    const glow = glowRef.current;
    if (!container || !glow || reduced || !fine) return;

    function onMove(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      const rect = container!.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      glow!.style.opacity = "1";
      glow!.style.transform = `translate3d(${(x - 160).toFixed(1)}px, ${(y - 160).toFixed(1)}px, 0)`;
    }

    function onLeave() {
      glow!.style.opacity = "0";
    }

    container.addEventListener("pointermove", onMove, { passive: true });
    container.addEventListener("pointerleave", onLeave, { passive: true });
    return () => {
      container.removeEventListener("pointermove", onMove);
      container.removeEventListener("pointerleave", onLeave);
    };
  }, [containerRef, glowRef, reduced, fine]);
}
