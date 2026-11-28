import { useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import type { Route } from "./router";

const spring = "cubic-bezier(.32,.72,0,1)";
const duration = 540;
const mobile = "(max-width: 720px)";
const reduced = "(prefers-reduced-motion: reduce)";

function isDetail(route: Route) {
  return route.page !== "record" && !route.sessionId && (
    !!route.recordId || !!route.view || ["settings", "courses", "demo", "viz"].includes(route.page)
  );
}

export function useWorkspaceMotion(canvas: RefObject<HTMLDivElement | null>, route: Route, standalone: boolean) {
  const url = location.href;
  const [canSwipe, setCanSwipe] = useState(false);
  const last = useRef({ url, length: history.length, detail: isDetail(route), parent: parentOf(url) });
  const animation = useRef<Animation | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; time: number } | null>(null);
  const movingBack = useRef(false);

  function parentOf(current: string): string | undefined {
    const entry = history.state?.pinWorkspace;
    return entry?.url === current ? entry.parent : undefined;
  }

  function slide(from: string, to: string, milliseconds = duration) {
    animation.current?.cancel();
    if (!matchMedia(reduced).matches) animation.current = canvas.current?.animate({ translate: [from, to] }, {
      duration: milliseconds, easing: spring
    }) ?? null;
  }

  useLayoutEffect(() => {
    const previous = last.current;
    if (previous.url === url) return;
    const length = history.length;
    const detail = isDetail(route);
    const back = movingBack.current || previous.parent === url || (previous.detail && !detail);
    if (!back && length > previous.length) {
      history.replaceState({ ...history.state, pinWorkspace: { url, parent: previous.url } }, "");
    }
    const parent = parentOf(url);
    last.current = { url, length, detail, parent };
    setCanSwipe(standalone && detail && !!parent);
    movingBack.current = false;
    drag.current = null;
    const node = canvas.current;
    node?.style.removeProperty("translate");
    animation.current?.cancel();
    if (!node || !matchMedia(mobile).matches || matchMedia(reduced).matches || (!detail && !back)) return;
    slide(back ? "-12% 0" : "100% 0", "0 0");
  }, [canvas, route, standalone, url]);

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!canSwipe || event.pointerType !== "touch" || !event.isPrimary || movingBack.current ||
      document.querySelector("dialog[open], [data-vaul-drawer][data-state=open]")) return;
    animation.current?.cancel();
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now() };
    if (event.isTrusted) event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    const distance = Math.max(0, event.clientX - active.x);
    if (Math.abs(event.clientY - active.y) > Math.max(distance, 12)) {
      finish(event, true);
      return;
    }
    if (canvas.current && !matchMedia(reduced).matches) canvas.current.style.translate = `${distance}px 0`;
  }

  function finish(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    drag.current = null;
    const distance = Math.max(0, event.clientX - active.x);
    const elapsed = Math.max(1, performance.now() - active.time);
    const node = canvas.current;
    const from = node?.style.translate || "0 0";
    node?.style.removeProperty("translate");
    const horizontal = distance > Math.abs(event.clientY - active.y);
    if (!cancelled && horizontal && (distance > innerWidth / 3 || (distance > 44 && distance / elapsed > .4))) {
      movingBack.current = true;
      history.back();
    } else {
      slide(from, "0 0", 200);
    }
  }

  return canSwipe ? {
    onPointerDown: start, onPointerMove: move,
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => finish(event),
    onPointerCancel: (event: PointerEvent<HTMLDivElement>) => finish(event, true),
    onLostPointerCapture: (event: PointerEvent<HTMLDivElement>) => finish(event, true)
  } : null;
}
