import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import type { HoleMap } from "../../data/course-catalog";

type Point = { x: number; y: number };
type Camera = Point & { zoom: number };
const home: Camera = { x: 0, y: 0, zoom: 1 };
const kinds = ["water", "cartpath", "fairway", "tee", "bunker", "green"];
const clamp = (value: number, minimum: number, maximum: number) => Math.min(maximum, Math.max(minimum, value));

export function fitHole(hole: HoleMap, width: number, height: number) {
  const mobile = width < 600 && height > width;
  const paths = [hole.route, ...hole.surfaces.filter(({ type }) =>
    ["fairway", "green", "tee", "bunker"].includes(type)).map(({ d }) => d)];
  const points = [hole.tee, hole.target, ...hole.carries.map(({ xy }) => xy)];
  for (const path of paths) {
    const coords = (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    for (let i = 0; i + 1 < coords.length; i += 2) points.push([coords[i], coords[i + 1]]);
  }
  // Course assets already project the tee-to-green axis straight up.
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const fit = Math.min(width * (mobile ? .65 : .90) / Math.max(1, right - left),
    (height - (mobile ? 164 : 52)) * .90 / Math.max(1, bottom - top));
  return { fit, x: (left + right) / 2, y: (top + bottom) / 2,
    screenX: width * (mobile ? .63 : .50), screenY: height / 2 - (mobile ? 12 : 0) };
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

type SwipeDirection = "next" | "previous";

export function HoleDiagram({ hole, actions, transition, onSwipe }: { hole: HoleMap; actions?: ReactNode; transition?: SwipeDirection; onSwipe?: (direction: SwipeDirection) => void }) {
  const frame = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const swipe = useRef<{ id: number; start: Point } | null>(null);
  const [size, setSize] = useState({ width: 480, height: 530 });
  const [camera, setCamera] = useState(home);
  const id = useId();
  const fairway = `${id}-fairway`, stripes = `${id}-stripes`, courseBounds = `${id}-bounds`;
  const canopy = `${id}-canopy`, canopyTexture = `${id}-canopy-texture`;
  const { width, height } = size;
  const { fit, x, y, screenX, screenY } = fitHole(hole, width, height);
  const mobile = width < 600 && height > width;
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
    const point = centered(event, event.currentTarget);
    swipe.current = mobile && event.pointerType === "touch" && camera.zoom === 1 && !pointers.current.size
      ? { id: event.pointerId, start: point } : null;
    pointers.current.set(event.pointerId, point);
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    const from = gesture(pointers.current);
    pointers.current.set(event.pointerId, centered(event, event.currentTarget));
    const to = gesture(pointers.current);
    setCamera((current) => moveCamera(current, from.span ? to.span / from.span : 1, from, to, width, height));
  }
  function end(event: PointerEvent<SVGSVGElement>) {
    pointers.current.delete(event.pointerId);
    if (swipe.current?.id !== event.pointerId) return;
    const { start } = swipe.current;
    swipe.current = null;
    if (event.type !== "pointerup") return;
    const point = centered(event, event.currentTarget);
    const dx = point.x - start.x, dy = point.y - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > 1.4 * Math.abs(dy)) onSwipe?.(dx < 0 ? "next" : "previous");
  }
  function zoom(factor: number) { setCamera((current) => moveCamera(current, factor, home, home, width, height)); }
  const scaleYards = camera.zoom > 2.5 ? 10 : camera.zoom > 1.5 ? 25 : 50;
  const scaleWidth = hole.scale * fit * camera.zoom * scaleYards / 50;
  const boundaries = hole.surfaces.filter(({ type }) => type === "course");
  const plants = hole.surfaces.filter(({ type }) => type === "wood" || type === "tree_row" || type === "tree");
  const targetDistance = hole.distances[1];

  return <div className="hole-diagram" ref={frame}>
    <svg ref={svg} data-hole-swipe={transition} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Mapped route for hole ${hole.number}`}
      onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <defs>
        <linearGradient id={fairway} x2="100%" y2="20%">
          <stop className="fairway-light" /><stop className="fairway-shade" offset="100%" />
        </linearGradient>
        <pattern id={stripes} patternUnits="userSpaceOnUse" width="32" height="32" patternTransform="rotate(-16)">
          <rect className="hole-mow-stripe" width="32" height="16" />
        </pattern>
        <clipPath id={courseBounds}>
          {boundaries.map(({ d }, index) => <path key={index} d={d} clipRule="evenodd" />)}
        </clipPath>
        <filter id={canopyTexture} x="0" y="0" width="96" height="96" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".052" numOctaves="3" seed="9" stitchTiles="stitch" />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" />
          <feComponentTransfer result="canopyMask"><feFuncA type="table" tableValues="0 0 .05 .42 .9 1 1" /></feComponentTransfer>
          <feFlood className="hole-canopy-light" />
          <feComposite in2="canopyMask" operator="in" result="woodLight" />
          <feBlend in="woodLight" in2="SourceGraphic" />
        </filter>
        <pattern id={canopy} patternUnits="userSpaceOnUse" width="96" height="96">
          <rect className="hole-canopy-base" width="96" height="96" />
          <rect className="hole-canopy-base" width="96" height="96" filter={`url(#${canopyTexture})`} />
        </pattern>
      </defs>
      <g className="hole-field"><g transform={`translate(${screenX} ${screenY})`}>
        <g className="hole-camera" transform={`translate(${camera.x} ${camera.y}) scale(${camera.zoom})`}>
          <g transform={`scale(${fit}) translate(${-x} ${-y})`}>
            {boundaries.map(({ d }, index) => <path key={index} className="hole-map-course" d={d} fillRule="evenodd" />)}
            <g clipPath={boundaries.length ? `url(#${courseBounds})` : undefined}>
              {plants.map(({ type, d }, index) => type === "wood"
                ? <path key={index} className="hole-map-wood" d={d} fillRule="evenodd" fill={`url(#${canopy})`} />
                : <g key={index} className={`hole-map-${type}`}>
                  <path className="hole-tree-shadow" d={d} />
                  <path className="hole-tree-top" d={d} />
                </g>)}
            </g>
            {kinds.flatMap((kind) => hole.surfaces.filter(({ type }) => type === kind).map(({ d }, index) =>
              <g key={`${kind}-${index}`}>
                {(kind === "green" || kind === "bunker" || kind === "tee") &&
                  <path className="hole-layer-relief" d={d} fillRule="evenodd" transform="translate(1 2.5)" />}
                <path className={`hole-surface hole-map-${kind}${kind === "water" ? " hole-layer-waterline" : ""}`} d={d} fillRule="evenodd"
                  fill={kind === "fairway" ? `url(#${fairway})` : undefined} />
                {kind === "fairway" && <path d={d} fillRule="evenodd" fill={`url(#${stripes})`} />}
              </g>))}
            {hole.neighbors.map((d, index) => <path key={index} className="hole-map-route hole-neighbor" d={d} />)}
            <path className="hole-map-route hole-route-halo" d={hole.route} />
            <path className="hole-map-route" d={hole.route} />
            <g className="hole-tee" transform={`translate(${hole.tee.join(" ")})`}><circle r="9" /><circle r="2.5" /><text x="0" y="25">Tee</text></g>
            {hole.carries.map(({ xy, number }) => <g key={number} className="hole-hazard" transform={`translate(${xy.join(" ")})`}><circle r="8" /><text y=".5" dominantBaseline="middle">{number}</text></g>)}
            <g className="hole-pin" aria-hidden="true" transform={`translate(${hole.target.join(" ")}) scale(${1 / (fit * camera.zoom)})`}>
              <circle r="13" />
              <circle r="2.5" />
              {targetDistance !== null && <text className="hole-target-yards" y="40">{targetDistance}</text>}
            </g>
          </g>
        </g>
      </g></g>
      <g className="hole-compass" transform={`translate(${mobile ? width - 34 : 33} ${mobile ? 118 : 34})`}><circle r="18" /><path transform={`rotate(${hole.north})`} d="M0-10 4 5 0 2-4 5Z" /><text y="32">N</text></g>
      <g className="hole-scale" transform={`translate(${mobile ? width * .31 : 17} ${height - (mobile ? 68 : 19)})`}><path d={`M0 -4V0H${scaleWidth}v-4`} /><text y="-7">{scaleYards} yd</text></g>
    </svg>
    <div className="hole-zoom yardage-control" aria-label="Map controls">
      {actions}
      <button type="button" aria-label="Zoom in" disabled={camera.zoom >= 4} onClick={() => zoom(1.4)}><Plus size={18} aria-hidden="true" /></button>
      <button type="button" aria-label="Zoom out" disabled={camera.zoom <= 1} onClick={() => zoom(1 / 1.4)}><Minus size={18} aria-hidden="true" /></button>
      <button type="button" aria-label="Reset map" disabled={camera === home} onClick={() => setCamera(home)}><RotateCcw size={16} aria-hidden="true" /></button>
    </div>
  </div>;
}
