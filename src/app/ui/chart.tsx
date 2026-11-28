import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { formatNumber, formatPercent } from "../common";
import { datePositions, monotoneCurve, trendDirection } from "./chart-curve";

export type ChartUnit = "number" | "percent";
export interface ChartDatum { id: string; timestamp: number; label: string; detail: string; value: number; recorded: number }
export interface ChartLandscape {
  path: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
  low: number;
  high: number;
  y: (value: number) => number;
}

export function weightedAverage(points: Pick<ChartDatum, "value" | "recorded">[]) {
  const count = points.reduce((sum, item) => sum + item.recorded, 0);
  return count ? points.reduce((sum, item) => sum + item.value * item.recorded, 0) / count : null;
}

function displayMetric(value: number | null, unit: ChartUnit, precision = 2): string {
  if (value === null) return "—";
  return unit === "percent" ? formatPercent(value) : formatNumber(value, precision);
}

export function Chart({
  points,
  unit,
  target,
  displayScale = 1,
  heading = "Scoring",
  basis,
  averageBasis,
  precision,
  smooth = false,
  comparison,
  aggregate,
  toPar = false,
  lowerIsBetter,
  showAverage = false,
  activeIndex,
  onActiveIndexChange,
  onInspectPoint,
  onOpenPoint,
  landscape
}: {
  points: ChartDatum[];
  unit: ChartUnit;
  target: number | null;
  displayScale?: number;
  heading?: string;
  basis?: string;
  averageBasis?: string;
  precision?: number;
  smooth?: boolean;
  comparison?: React.ReactNode;
  aggregate?: number | null;
  toPar?: boolean;
  lowerIsBetter?: boolean;
  showAverage?: boolean;
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onInspectPoint?: (id: string) => void;
  onOpenPoint?: (id: string) => void;
  landscape?: (plot: ChartLandscape) => ReactNode;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const maskId = useId();
  const frame = useRef(0);
  const pointer = useRef<number | null>(null);
  const tick = useRef<number | null>(null);
  const position = useRef(0);
  const [cursor, setCursor] = useState<number | null>(null);
  const [settled, setSettled] = useState(false);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const width = 800;
  const height = 280;
  const padding = { left: 22, right: 22, top: 28, bottom: 34 };
  const values = points.map((point) => point.value);
  const minValue = Math.min(...values, ...(target === null ? [] : [target]));
  const maxValue = Math.max(...values, ...(target === null ? [] : [target]));
  const spread = Math.max(maxValue - minValue, unit === "percent" ? 0.08 : 0.8);
  const low = unit === "percent" ? Math.max(0, minValue - spread * 0.18) : minValue - spread * 0.18;
  const high = maxValue + spread * 0.18;
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const positions = datePositions(points.map((point) => point.timestamp));
  const x = (relative: number) => padding.left + relative * plotWidth;
  function relativeAt(index: number) {
    const left = Math.floor(index);
    return positions[left] + (positions[Math.ceil(index)] - positions[left]) * (index - left);
  }
  function indexAt(relative: number) {
    const right = positions.findIndex((point) => point > relative);
    if (right === -1) return positions.length - 1;
    if (right === 0) return 0;
    const left = right - 1;
    return left + (relative - positions[left]) / (positions[right] - positions[left]);
  }
  const y = (value: number) => padding.top + ((high - value) / (high - low || 1)) * plotHeight;
  const trend = smooth ? points.map((point, index) =>
    weightedAverage(points.slice(Math.max(0, index - 4), index + 1)) ?? point.value
  ) : values;
  const curve = monotoneCurve(trend, positions);
  const path = curve.path(x, y);
  const averagePath = showAverage ? monotoneCurve(points.map((point, index) =>
    weightedAverage(points.slice(Math.max(0, index - 2), index + 1)) ?? point.value
  ), positions).path(x, y) : null;
  const active = points[activeIndex];
  const cursorPosition = cursor ?? (aggregate === undefined && !settled ? activeIndex : null);
  const cursorX = cursorPosition === null ? null : x(relativeAt(cursorPosition));
  const direction = trendDirection(trend[0], trend.at(-1), lowerIsBetter);
  const value = aggregate === undefined ? active?.value ?? null : aggregate;
  const scaled = value === null ? null : value * displayScale;
  const shown = toPar && scaled === 0 ? "E" : (toPar && scaled !== null && scaled > 0 ? "+" : "") + displayMetric(scaled, unit, aggregate === undefined ? undefined : precision);

  function scrub(event: React.PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const svgX = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()).x;
    const relativeX = Math.min(1, Math.max(0, (svgX - padding.left) / plotWidth));
    position.current = indexAt(relativeX);
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      setSettled(false);
      setCursor(position.current);
      const index = Math.round(position.current);
      if (tick.current === index) return;
      tick.current = index;
      if (pointer.current !== null) navigator.vibrate?.(1);
      onActiveIndexChange(index);
      if (points[index]) onInspectPoint?.(points[index].id);
    });
  }

  function selectRange(index: number) {
    cancelAnimationFrame(frame.current);
    tick.current = null;
    setCursor(null);
    setSettled(false);
    onActiveIndexChange(index);
    if (points[index]) onInspectPoint?.(points[index].id);
  }

  function release() {
    pointer.current = null;
    tick.current = null;
    cancelAnimationFrame(frame.current);
    const latest = points.length - 1;
    onActiveIndexChange(latest);
    setSettled(true);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setCursor(null);
      return;
    }
    const start = relativeAt(position.current);
    const end = positions[latest];
    const time = performance.now();
    const animate = (now: number) => {
      const t = (now - time) / 240;
      if (t >= 1) {
        setCursor(null);
        return;
      }
      const damping = 8 * t;
      position.current = indexAt(end + (start - end) * (1 + damping) * Math.exp(-damping));
      setCursor(position.current);
      frame.current = requestAnimationFrame(animate);
    };
    frame.current = requestAnimationFrame(animate);
  }

  return (
    <div className={points.length === 1 ? "chart-wrap chart-wrap--single" : "chart-wrap"} data-direction={direction}>
      <div className="chart__reading" aria-live="polite">
        <h2>{heading}</h2><div className="chart-value"><strong key={heading + shown}>{shown}</strong></div>
        <span key={active && aggregate === undefined ? active.id : heading} className="chart-caption">{[
          aggregate === undefined ? basis : averageBasis ?? basis,
          aggregate === undefined && active ? `Single Round: ${active.label}, ${active.detail}` : `${points.length} ${points.length === 1 ? "round" : "rounds"}`
        ].filter(Boolean).join(" · ")}</span>
        {aggregate !== undefined && comparison}
        {aggregate === undefined && active && onOpenPoint && <button className="text-button chart-source" onClick={() => onOpenPoint(active.id)}>Open source round</button>}
      </div>
      <div className="chart-control">
      <svg
        ref={svgRef}
        className="performance-chart"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          pointer.current = event.pointerId;
          tick.current = null;
          event.currentTarget.setPointerCapture(event.pointerId);
          scrub(event);
        }}
        onPointerMove={(event) => { if (pointer.current === event.pointerId || (pointer.current === null && event.pointerType === "mouse" && matchMedia("(any-hover: hover)").matches)) scrub(event); }}
        onLostPointerCapture={(event) => { if (pointer.current === event.pointerId) release(); }}
        onPointerLeave={() => { if (pointer.current === null && tick.current !== null) release(); }}
      >
        {landscape?.({ path, left: padding.left, right: width - padding.right, top: padding.top, bottom: height - padding.bottom, low, high, y })}
        {points.length > 0 && <line x1={padding.left} x2={width - padding.right} y1={y(values[0])} y2={y(values[0])} className="chart-baseline" />}
        {target !== null && <line x1={padding.left} x2={width - padding.right} y1={y(target)} y2={y(target)} className="chart-target" />}
        {averagePath && <path d={averagePath} className="chart-average" />}
        <defs><mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
          <rect width={width} height={height} className="chart-mask-future" />
          {cursorX === null || <rect width={cursorX} height={height} className="chart-mask-past" />}
        </mask></defs>
        <path d={path} pathLength={1} className="chart-line" mask={cursorX === null ? undefined : `url(#${maskId})`} />
        {smooth && <g className="chart-raw-points">
          {points.map((point, index) => <circle key={point.id} cx={x(positions[index])} cy={y(point.value)} r={1} />)}
        </g>}
        {cursorPosition !== null && cursorX !== null && <>
          <line x1={cursorX} x2={cursorX} y1={padding.top} y2={height - padding.bottom} className="chart-crosshair" />
          <circle cx={smooth && active ? x(positions[activeIndex]) : cursorX} cy={y(smooth && active ? active.value : curve.valueAt(cursorPosition))} r={1} className="chart-point chart-point--active" />
        </>}
        {cursorX === null && points.length === 1 && <circle cx={x(positions[0])} cy={y(values[0])} r={1} className="chart-point chart-point--active" />}
      </svg>
      <input type="range" className="pin-scrubber" min={0} max={points.length - 1} value={activeIndex}
        aria-label="Select Round on Chart"
        aria-valuetext={active ? `${active.label}: ${displayMetric(active.value * displayScale, unit)}` : undefined}
        onChange={(event) => selectRange(event.currentTarget.valueAsNumber)}
        onKeyDown={(event) => {
          const index = event.key === "Home" ? 0 : event.key === "End" ? points.length - 1 :
            event.key === "ArrowLeft" || event.key === "ArrowDown" ? activeIndex - 1 :
            event.key === "ArrowRight" || event.key === "ArrowUp" ? activeIndex + 1 : null;
          if (index === null) return;
          event.preventDefault();
          selectRange(Math.max(0, Math.min(points.length - 1, index)));
        }} />
      </div>
    </div>
  );
}
