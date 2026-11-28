import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";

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
  options?: { pinned?: boolean; skipWhenReduced?: boolean }
) {
  const pinned = options?.pinned ?? false;
  const skipWhenReduced = options?.skipWhenReduced ?? false;
  const callbackRef = useRef(onProgress);
  callbackRef.current = onProgress;

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const frame = pinned ? element.firstElementChild : null;
    const reduced = matchMedia(reducedQuery);
    let raf = 0;
    let previous = -1;

    function measure() {
      raf = 0;
      if (reduced.matches && skipWhenReduced) {
        previous = -1;
        return;
      }
      const rect = element!.getBoundingClientRect();
      const travel = frame ? rect.height - frame.getBoundingClientRect().height : rect.height;
      const progress = reduced.matches || travel < 1 ? 1 : clamp01(-rect.top / travel);
      if (previous === progress) return;
      previous = progress;
      callbackRef.current(progress);
    }

    function schedule() {
      if (!raf) raf = requestAnimationFrame(measure);
    }

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    reduced.addEventListener("change", schedule);
    const resize = new ResizeObserver(schedule);
    resize.observe(element);
    measure();

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reduced.removeEventListener("change", schedule);
      resize.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [ref, pinned, skipWhenReduced]);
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

/** Fine-pointer tilt for large preview objects. The hit area stays on the parent scene. */
export function useGlassTilt() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const fine = useFinePointer();

  useEffect(() => {
    const object = ref.current;
    if (!object || reduced || !fine) return;

    let raf = 0;
    let next = "";
    function schedule() {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        object!.style.transform = next;
        raf = 0;
      });
    }

    function onMove(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      const bounds = object!.getBoundingClientRect();
      const x = (clamp01((event.clientX - bounds.left) / bounds.width) - 0.5) * 4;
      const y = (clamp01((event.clientY - bounds.top) / bounds.height) - 0.5) * 4;
      next = `perspective(1200px) rotateX(${-y}deg) rotateY(${x}deg)`;
      schedule();
    }

    function onLeave() {
      next = "";
      schedule();
    }

    object.addEventListener("pointermove", onMove, { passive: true });
    object.addEventListener("pointerleave", onLeave, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      object.style.transform = "";
      object.removeEventListener("pointermove", onMove);
      object.removeEventListener("pointerleave", onLeave);
    };
  }, [reduced, fine]);

  return ref;
}
