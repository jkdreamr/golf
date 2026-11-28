import { useEffect, useRef, useSyncExternalStore } from "react";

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

/** The glass and its current face share a tilt on fine pointers. */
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
        if (next) object!.style.setProperty("--product-tilt", next);
        else object!.style.removeProperty("--product-tilt");
        raf = 0;
      });
    }

    function onMove(event: PointerEvent) {
      const face = (event.target as Element).closest<HTMLElement>("[data-product]");
      if (event.pointerType !== "mouse" || !face || object!.dataset.motion !== "scrub") return onLeave();
      const bounds = face.getBoundingClientRect();
      const x = (clamp01((event.clientX - bounds.left) / bounds.width) - 0.5) * 4;
      const y = (clamp01((event.clientY - bounds.top) / bounds.height) - 0.5) * 4;
      next = `perspective(1200px) rotateX(${-y}deg) rotateY(${x}deg)`;
      schedule();
    }

    function onLeave() {
      if (!next) return;
      next = "";
      schedule();
    }

    object.addEventListener("pointermove", onMove, { passive: true });
    object.addEventListener("pointerleave", onLeave, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      object.style.removeProperty("--product-tilt");
      object.removeEventListener("pointermove", onMove);
      object.removeEventListener("pointerleave", onLeave);
    };
  }, [reduced, fine]);

  return ref;
}
