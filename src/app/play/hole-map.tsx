import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import type { HoleMap } from "../../data/course-catalog";

type Point = { x: number; y: number };
type Camera = Point & { zoom: number };
const home: Camera = { x: 0, y: 0, zoom: 1 };
const kinds = ["water", "fairway", "tee", "bunker", "green"];
const contours = Array.from({ length: 42 }, (_, index) => {
  const h = index * 19 - 135;
  return `M-460 ${h + 100}C-180 ${h + 110} -45 ${h - 96} 138 ${h - 20}S310 ${h + 108} 450 ${h + 34}S664 ${h - 44} 940 ${h + 28}`;
});
const clamp = (value: number, minimum: number, maximum: number) => Math.min(maximum, Math.max(minimum, value));

export function fitHole(hole: HoleMap, width: number, height: number) {
  const angle = width / height > 1.12 ? 42 : 0;
  const radians = angle * Math.PI / 180;
  const route = (hole.route.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const points = [hole.tee, hole.target, ...hole.carries.map(({ xy }) => xy)];
  for (let i = 0; i + 1 < route.length; i += 2) points.push([route[i], route[i + 1]]);
  const projected = points.map(([x, y]) => ({
    x: x * Math.cos(radians) - y * Math.sin(radians),
    y: x * Math.sin(radians) + y * Math.cos(radians)
  }));
  const xs = projected.map(({ x }) => x), ys = projected.map(({ y }) => y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const fit = Math.min(width * .76 / Math.max(1, right - left), height * .81 / Math.max(1, bottom - top));
  return { angle, fit, x: (left + right) / 2, y: (top + bottom) / 2 };
}

export function moveCamera(camera: Camera, factor: number, from: Point, to: Point, width: number, height: number): Camera {
  const zoom = clamp(camera.zoom * factor, 1, 4);
  if (zoom === 1) return home;
  const ratio = zoom / camera.zoom;
  const maxX = (zoom - 1) * width / 2, maxY = (zoom - 1) * height / 2;
  return { zoom, x: clamp(to.x - (from.x - camera.x) * ratio, -maxX, maxX), y: clamp(to.y - (from.y - camera.y) * ratio, -maxY, maxY) };
}

function gesture(points: Map<number, Point>) {
  const [a, b] = points.values();
  return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.hypot(a.x - b.x, a.y - b.y) } : { ...a, span: 1 };
}

export function HoleDiagram({ hole }: { hole: HoleMap }) {
  const frame = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const [size, setSize] = useState({ width: 480, height: 530 });
  const [camera, setCamera] = useState(home);
  const grid = useId();
  const { width, height } = size;
  const { angle, fit, x, y } = fitHole(hole, width, height);
  useLayoutEffect(() => {
    const node = frame.current;
    if (!node) return;
    const measure = ({ width, height }: { width: number; height: number }) => {
      if (width && height) setSize((current) => current.width === width && current.height === height ? current : { width, height });
    };
    measure(node.getBoundingClientRect());
    const observer = new ResizeObserver(([{ contentRect }]) => measure(contentRect));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const reset = () => setCamera(home);
    window.addEventListener("beforeprint", reset);
    return () => window.removeEventListener("beforeprint", reset);
  }, []);
  useEffect(() => {
    const node = svg.current;
    if (!node) return;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const point = centered(event, node);
      setCamera((current) => moveCamera(current, Math.exp(-event.deltaY / 220), point, point, width, height));
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, [width, height]);
  function centered(event: { clientX: number; clientY: number }, node: SVGSVGElement) {
    const rect = node.getBoundingClientRect();
    return { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 };
  }
  function start(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || pointers.current.size >= 2) return;
    pointers.current.set(event.pointerId, centered(event, event.currentTarget));
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    const from = gesture(pointers.current);
    pointers.current.set(event.pointerId, centered(event, event.currentTarget));
    const to = gesture(pointers.current);
    setCamera((current) => moveCamera(current, from.span ? to.span / from.span : 1, from, to, width, height));
  }
  function end(event: PointerEvent<SVGSVGElement>) { pointers.current.delete(event.pointerId); }
  function zoom(factor: number) { setCamera((current) => moveCamera(current, factor, home, home, width, height)); }
  const scaleYards = camera.zoom > 2.5 ? 10 : camera.zoom > 1.5 ? 25 : 50;
  const scaleWidth = hole.scale * fit * camera.zoom * scaleYards / 50;

  return <div className="hole-diagram" ref={frame}>
    <svg ref={svg} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Mapped route for hole ${hole.number}`}
      onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <defs><pattern id={grid} width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".65" fill="currentColor" opacity=".13" /></pattern></defs>
      <rect width={width} height={height} fill={`url(#${grid})`} />
      <g transform={`translate(${width / 2} ${height / 2})`}>
        <g className="hole-camera" transform={`translate(${camera.x} ${camera.y}) scale(${camera.zoom})`}>
          <g transform={`scale(${fit}) translate(${-x} ${-y}) rotate(${angle})`}>
            <g className="hole-contours">{contours.map((d) => <path key={d} d={d} />)}</g>
            {kinds.flatMap((kind) => hole.surfaces.filter(({ type }) => type === kind).map(({ d }, index) =>
              <path key={`${kind}-${index}`} className={`hole-surface hole-map-${kind}`} d={d} fillRule="evenodd" />))}
            {hole.neighbors.map((d, index) => <path key={index} className="hole-map-route hole-neighbor" d={d} />)}
            <path className="hole-map-route hole-route-halo" d={hole.route} />
            <path className="hole-map-route" d={hole.route} />
            <g className="hole-tee" transform={`translate(${hole.tee.join(" ")}) rotate(${-angle})`}><circle r="9" /><circle r="2.5" /><text x="0" y="25">Tee</text></g>
            <g className="hole-pin" transform={`translate(${hole.target.join(" ")}) rotate(${-angle})`}><circle r="11.5" /><path d="M-3 5V-6L5-3-3 0" /></g>
            {hole.carries.map(({ xy, number }) => <g key={number} className="hole-hazard" transform={`translate(${xy.join(" ")}) rotate(${-angle})`}><circle r="8" /><text y=".5" dominantBaseline="middle">{number}</text></g>)}
          </g>
        </g>
      </g>
      <g className="hole-compass" transform="translate(33 34)"><circle r="18" /><path transform={`rotate(${hole.north + angle})`} d="M0-10 4 5 0 2-4 5Z" /><text y="32">N</text></g>
      <g className="hole-scale" transform={`translate(17 ${height - 19})`}><path d={`M0 -4V0H${scaleWidth}v-4`} /><text y="-7">{scaleYards} yd</text></g>
    </svg>
    <div className="hole-zoom yardage-control" aria-label="Map controls">
      <button type="button" aria-label="Zoom in" disabled={camera.zoom >= 4} onClick={() => zoom(1.4)}>+</button>
      <button type="button" aria-label="Zoom out" disabled={camera.zoom <= 1} onClick={() => zoom(1 / 1.4)}>−</button>
      <button type="button" aria-label="Reset map" disabled={camera === home} onClick={() => setCamera(home)}>↺</button>
    </div>
  </div>;
}
