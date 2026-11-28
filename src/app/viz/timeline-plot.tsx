import { useId, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { svgPoint, useScrub } from "./scrub";
import { day, eventLane, eventScore, eventType, fitWindow, flagLabel, monthTicks, nearestEvent, scoreText, type DatedEvent, type TimeWindow } from "./timeline-data";

const month = new Intl.DateTimeFormat(undefined, { month: "short" });
const year = new Intl.DateTimeFormat(undefined, { year: "numeric" });
const overviewDate = new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric" });

export function useInstrumentWidth(enabled = true) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 360, wide: false });
  useLayoutEffect(() => {
    const node = ref.current;
    if (!enabled || !node) return;
    const instrument = node.closest(".viz-instrument");
    const measure = () => setSize({ width: Math.max(250, node.clientWidth), wide: (instrument?.clientWidth ?? node.clientWidth) >= 720 });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    if (instrument) observer.observe(instrument);
    return () => observer.disconnect();
  }, [enabled]);
  return { ref, ...size };
}

export function TimelinePlot({ rows, visible, selected, view, width, select, focusScrubber }: {
  rows: DatedEvent[]; visible: DatedEvent[]; selected?: DatedEvent; view: TimeWindow; width: number; select: (index: number) => void;
  focusScrubber: () => void;
}) {
  const clipId = useId();
  const height = width >= 600 ? 366 : 260;
  const left = width >= 600 ? 91 : 61;
  const right = width - 14;
  const start = 35, end = height - 12;
  const span = end - start;
  const roundEnd = start + span * .48;
  const practiceEnd = start + span * .73;
  const practiceY = (roundEnd + practiceEnd) / 2 + 4;
  const journalY = (practiceEnd + end) / 2 + 9;
  const x = (time: number) => left + (time - view.start) / (view.end - view.start) * (right - left);
  const rounds = visible.filter(({ kind }) => kind === "round");
  const scores = rows.flatMap((event) => eventScore(event) ?? []);
  const low = Math.min(-2, ...scores), high = Math.max(2, ...scores);
  const roundY = (score: number) => start + 14 + (score - low) / (high - low) * (roundEnd - start - 28);
  const pointY = (event: DatedEvent) => eventLane(event) === "round" ? roundY(eventScore(event) ?? 0) :
    eventLane(event) === "practice" ? practiceY : journalY;
  let drawing = false;
  const trace = rounds.map((record) => {
    const score = eventScore(record);
    if (score === null) { drawing = false; return ""; }
    const op = drawing ? "L" : "M";
    drawing = true;
    return `${op}${x(record.time)},${roundY(score)}`;
  }).join("");
  const scrub = useScrub(rows.length, selected ? rows.indexOf(selected) : 0, select);
  const pointer = scrub.surface((event) => {
    const point = svgPoint(event);
    if (!point) return null;
    const hit = nearestEvent(visible, view.start + (point.x - left) / (right - left) * (view.end - view.start), selected?.key);
    return hit ? rows.indexOf(hit) : null;
  });
  const flags = visible.filter((event) => eventType(event) === "lesson" || eventType(event) === "equipment");
  const journal = visible.filter((event) => eventLane(event) === "journal");
  const labels = new Map<string, { text: string; anchor: "start" | "end"; x: number; low: number; high: number }>();
  const priority = selected && journal.includes(selected) ? [selected, ...journal.filter((entry) => entry !== selected)] : journal;
  for (const entry of priority) {
    const text = flagLabel(entry.title);
    const width = text.length * 5.7 + 5;
    const pos = x(entry.time);
    const anchor = pos + width > right ? "end" : "start";
    const low = anchor === "end" ? pos - width : pos;
    const high = low + width;
    if (![...labels.values()].some((label) => low < label.high && high > label.low)) labels.set(entry.key, { text, anchor, x: pos, low, high });
  }
  return <svg className="viz-timeline-plot" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" data-testid="timeline-plot"
    {...pointer} onPointerDown={(event) => {
      pointer.onPointerDown(event);
      if (event.isPrimary && event.button === 0) focusScrubber();
    }} onPointerMove={(event) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) pointer.onPointerMove(event);
    }}>
    <defs><clipPath id={clipId}><rect className="viz-timeline-reveal" x={left - 6} y={start} width={right - left + 12} height={span} /></clipPath></defs>
    <rect className="viz-timeline-track" x={left} y={start} width={right - left} height={span} rx="9" />
    {monthTicks(view, right - left).map((time) => <g key={time} className="viz-timeline-tick">
      <line x1={x(time)} x2={x(time)} y1={start} y2={end} />
      <text x={Math.min(right - 17, Math.max(left + 11, x(time)))} y="21" textAnchor="middle">
        {new Date(time).getMonth() === 0 ? year.format(time) : month.format(time)}
      </text>
    </g>)}
    {[roundEnd, practiceEnd].map((y) => <line className="viz-timeline-divider" key={y} x1="4" x2={right} y1={y} y2={y} />)}
    <g className="viz-timeline-lanes">
      <text x="4" y={start + 19}>Rounds</text>
      <text className="viz-timeline-units" x="4" y={start + 34}>To par</text>
      <text x="4" y={practiceY + 4}>Practice</text>
      <text x="4" y={journalY + 4}>Journal</text>
    </g>
    <g clipPath={`url(#${clipId})`}>
      <path className="viz-timeline-baselines" d={[roundY(0), practiceY, journalY].map((y) => `M${left},${y}H${right}`).join("")} />
      {trace && <path className="viz-timeline-trace" d={trace} />}
      {visible.map((event) => {
        const px = x(event.time), py = pointY(event);
        const label = labels.get(event.key);
        switch (eventLane(event)) {
          case "round": return <circle key={event.key} className="viz-timeline-round" data-unknown={eventScore(event) === null} cx={px} cy={py} r="3.5" />;
          case "practice": return <line key={event.key} className="viz-timeline-practice" x1={px} x2={px} y1={py - 6} y2={py + 6} />;
          case "journal": return <g className="viz-timeline-journal" key={event.key}>
            {flags.includes(event) ? <path d={`M${px},${py}v-14h8l-3,3 3,3h-8`} /> : <circle cx={px} cy={py} r="2.6" />}
            {label && <text x={label.x} y={py - 20} textAnchor={label.anchor}>{label.text}</text>}
          </g>;
        }
      })}
    </g>
    {selected && <g className="viz-timeline-cursor">
      <line x1={x(selected.time)} x2={x(selected.time)} y1={start - 5} y2={end} />
      <circle cx={x(selected.time)} cy={pointY(selected)} r="6.5" />
      {(selected.kind !== "round" || eventScore(selected) !== null) && <circle cx={x(selected.time)} cy={pointY(selected)} r="2.6" />}
    </g>}
    {scores.length > 0 && <text className="viz-timeline-scale" x={left - 7} y={roundY(high) + 4} textAnchor="end">{scoreText(high)}</text>}
  </svg>;
}

export function TimelineOverview({ rows, history, view, width, move, resize }: {
  rows: DatedEvent[]; history: TimeWindow; view: TimeWindow; width: number; move: (start: number) => void;
  resize: (next: TimeWindow) => void;
}) {
  const drag = useRef<{ id: number; action: "start" | "end" | "pan"; time: number } | null>(null);
  const span = view.end - view.start;
  const all = history.end - history.start;
  const travel = all - span;
  const minSpan = Math.min(14 * day, all);
  const zoomable = minSpan < all;
  const x = (time: number) => 4 + (time - history.start) / all * (width - 8);
  const start = x(view.start), end = x(view.end);
  const marker = (event: PointerEvent<SVGSVGElement>) => {
    const point = svgPoint(event);
    return point ? history.start + (point.x - 4) / (width - 8) * all : null;
  };
  const change = (time: number) => {
    if (!drag.current) return;
    const { action, time: anchor } = drag.current;
    if (action === "start") resize({ start: Math.max(history.start, Math.min(anchor - minSpan, time)), end: anchor });
    else if (action === "end") resize({ start: anchor, end: Math.min(history.end, Math.max(anchor + minSpan, time)) });
    else move(time - anchor);
  };
  const label = `${overviewDate.format(view.start)} to ${overviewDate.format(view.end)}`;
  return <div className="viz-timeline-overview">
    <div><span>{overviewDate.format(history.start)}</span><span>{overviewDate.format(history.end)}</span></div>
    {travel > 0 && <input type="range" className="sr-only" aria-label="Pan time window" min="0" max="100"
      value={Math.round(100 * (view.start - history.start) / travel)} onChange={(event) => move(history.start + event.currentTarget.valueAsNumber / 100 * travel)}
      aria-valuetext={label} />}
    {zoomable && <input type="range" className="sr-only" aria-label="Zoom time window" min="0" max="100"
      value={Math.round(100 * (span - minSpan) / (all - minSpan))} aria-valuetext={label} onChange={(event) => {
        const nextSpan = minSpan + event.currentTarget.valueAsNumber / 100 * (all - minSpan);
        resize(fitWindow(history, nextSpan, view.end - nextSpan));
      }} />}
    <svg viewBox={`0 0 ${width} 44`} aria-hidden="true" data-testid="timeline-overview" data-draggable={travel > 0 || zoomable}
      onPointerDown={(event) => {
        const time = marker(event);
        if (time === null || !event.isPrimary || event.button !== 0) return;
        const pixel = x(time);
        const edgeHit = Math.min(14, (end - start) / 3);
        const action = zoomable && Math.abs(pixel - start) < edgeHit ? "start"
          : zoomable && Math.abs(pixel - end) < edgeHit ? "end" : "pan";
        if (action === "pan" && travel <= 0) return;
        const anchor = action === "start" ? view.end : action === "end" ? view.start
          : time >= view.start && time <= view.end ? time - view.start : span / 2;
        drag.current = { id: event.pointerId, action, time: anchor };
        event.currentTarget.setPointerCapture(event.pointerId);
        if (action === "pan") change(time);
      }}
      onPointerMove={(event) => {
        const time = marker(event);
        if (time !== null && drag.current?.id === event.pointerId) change(time);
      }}
      onLostPointerCapture={() => { drag.current = null; }}>
      <rect className="viz-timeline-overview-track" x="4" y="7" width={width - 8} height="30" rx="6" />
      {rows.map((event) => <line className="viz-timeline-overview-mark" key={event.key} x1={x(event.time)} x2={x(event.time)} y1="13" y2="31" />)}
      <rect className="viz-timeline-window" x={start} y="7" width={end - start} height="30" rx="6" />
      {zoomable && [start + 5, end - 5].map((px) => <line key={px} className="viz-timeline-window-edge" x1={px} x2={px} y1="18" y2="26" />)}
    </svg>
  </div>;
}
