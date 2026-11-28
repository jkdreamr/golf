import { useLayoutEffect, useRef } from "react";

const divisions = 80;
const namespace = "http://www.w3.org/2000/svg";

function sample(path: SVGPathElement) {
  const length = path.getTotalLength();
  return Array.from({ length: divisions + 1 }, (_, index) => path.getPointAtLength(length * index / divisions));
}

export function useRangeMorph(range: string, version: string) {
  const root = useRef<HTMLDivElement>(null);
  const previous = useRef<{ range: string; points: DOMPoint[] } | null>(null);
  const cancel = useRef<() => void>(() => {});

  useLayoutEffect(() => {
    const path = root.current?.querySelector<SVGPathElement>(".chart-line");
    const before = previous.current;
    if (!path) { previous.current = null; return; }
    const after = sample(path);
    previous.current = { range, points: after };
    if (!before || before.range === range || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const stroke = getComputedStyle(path).stroke;
    const overlay = document.createElementNS(namespace, "path");
    overlay.setAttribute("class", "game-range-overlay");
    overlay.setAttribute("stroke", stroke);
    path.style.animation = "none";
    path.style.opacity = "0";
    path.after(overlay);
    let frame = 0;
    const start = performance.now();
    function stop() {
      cancelAnimationFrame(frame);
      overlay.remove();
      if (path) path.style.opacity = "";
      cancel.current = () => {};
    }
    function draw(time: number) {
      const progress = Math.min(1, Math.max(0, (time - start) / 180));
      if (progress === 1) { previous.current = { range, points: after }; stop(); return; }
      const mix = 1 - (1 - progress) ** 3;
      const points = after.map((point, index) => new DOMPoint(
        before!.points[index].x + (point.x - before!.points[index].x) * mix,
        before!.points[index].y + (point.y - before!.points[index].y) * mix,
      ));
      overlay.setAttribute("d", points.map(({ x, y }, index) => `${index ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(""));
      previous.current = { range, points };
      frame = requestAnimationFrame(draw);
    }
    cancel.current = () => { previous.current = { range, points: after }; stop(); };
    draw(start);
    return stop;
  }, [range, version]);

  return { root, interrupt: () => cancel.current() };
}
