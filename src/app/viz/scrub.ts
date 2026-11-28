import { useEffect, useRef } from "react";
import type { InputHTMLAttributes, KeyboardEvent, PointerEvent } from "react";

export function useScrub(count: number, selected: number, select: (index: number) => void) {
  const pointer = useRef<number | null>(null);
  const pending = useRef<number | null>(null);
  const frame = useRef(0);
  const latest = useRef(select);
  latest.current = select;
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  function commit() {
    if (pending.current !== null) latest.current(pending.current);
    pending.current = null;
  }
  function key(event: KeyboardEvent) {
    let next: number;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;
    else if (event.key === "ArrowRight" || event.key === "ArrowUp") next = selected + 1;
    else if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = selected - 1;
    else return;
    event.preventDefault();
    select(Math.max(0, Math.min(next, count - 1)));
  }
  function surface(indexAt: (event: PointerEvent<SVGSVGElement>) => number | null) {
    return {
      onPointerDown(event: PointerEvent<SVGSVGElement>) {
        if (event.button !== 0 || pointer.current !== null) return;
        const index = indexAt(event);
        if (index === null) return;
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        pending.current = index;
        commit();
      },
      onPointerMove(event: PointerEvent<SVGSVGElement>) {
        if (pointer.current !== event.pointerId && (pointer.current !== null || event.pointerType !== "mouse" ||
            (!event.movementX && !event.movementY))) return;
        pending.current = indexAt(event);
        cancelAnimationFrame(frame.current);
        frame.current = requestAnimationFrame(commit);
      },
      onPointerUp(event: PointerEvent<SVGSVGElement>) {
        if (pointer.current !== event.pointerId) return;
        cancelAnimationFrame(frame.current);
        pending.current = indexAt(event) ?? pending.current;
        commit();
        pointer.current = null;
      },
      onLostPointerCapture() { pointer.current = null; },
      onPointerCancel() { pointer.current = null; pending.current = null; cancelAnimationFrame(frame.current); }
    };
  }
  function range(label: string, valueText: string, min = 0): InputHTMLAttributes<HTMLInputElement> {
    return {
      type: "range", className: "pin-scrubber", min, max: min + count - 1, value: min + selected,
      "aria-label": label, "aria-valuetext": valueText,
      onKeyDown: key,
      onChange: (event) => select(event.currentTarget.valueAsNumber - min)
    };
  }
  return { range, surface };
}

export function svgPoint(event: PointerEvent<SVGSVGElement>) {
  const matrix = event.currentTarget.getScreenCTM();
  return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : null;
}
