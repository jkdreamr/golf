import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import { ArrowDownToLine } from "lucide-react";
import type { HoleRecord } from "../../domain/types";
import { monotoneCurve } from "../ui/chart-curve";
import { clamp01, useMagnetic, useReducedMotion, useScrollProgress } from "./motion";
import { scoringTrend } from "./trend";

export function ScorecardToSignatureMorph({
  sectionRef,
  holes,
  selectedHole
}: {
  sectionRef: RefObject<HTMLElement | null>;
  holes: readonly HoleRecord[];
  selectedHole: number;
}) {
  const trace = useRef<SVGPathElement>(null);
  const nodes = useRef<SVGGElement>(null);
  const latest = useRef(0);
  const values = useMemo(() => holes.flatMap((hole, i) => (
    hole.score === null || hole.par === null ? [] : [{ i, delta: hole.score - hole.par }]
  )), [holes]);

  function draw(progress: number) {
    latest.current = progress;
    const blend = clamp01(progress * 1.45);
    const points = values.map(({ i, delta }) => {
      const scored = Math.max(-3, Math.min(3, delta));
      const angle = (i / holes.length) * Math.PI * 2 - Math.PI / 2;
      const radius = 52 + scored * 8;
      const x = 15 + i * (190 / Math.max(1, holes.length - 1));
      const y = 100 - scored * 14;
      return [
        x + (110 + Math.cos(angle) * radius - x) * blend,
        y + (100 + Math.sin(angle) * radius - y) * blend
      ];
    });
    if (trace.current && points.length) {
      const coordinates = points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`);
      trace.current.setAttribute("d", "M" + coordinates.join("L") + (blend > 0.95 ? "Z" : ""));
    }
    points.forEach(([x, y], index) => {
      const node = nodes.current?.children[index];
      node?.setAttribute("cx", x.toFixed(2));
      node?.setAttribute("cy", y.toFixed(2));
    });
  }

  useScrollProgress(sectionRef, draw, { pinned: true });
  useEffect(() => { draw(latest.current); }, [values]);

  return (
    <svg className="yardage-score-morph" viewBox="0 0 220 200" aria-hidden="true" focusable="false">
      <path ref={trace} />
      <g ref={nodes}>
        {values.map(({ i }) => <circle key={i} r={i === selectedHole ? 5 : 3} />)}
      </g>
    </svg>
  );
}

export function ContoursToChartMorph({ sectionRef }: { sectionRef: RefObject<HTMLElement | null> }) {
  const contours = useRef<SVGGElement>(null);
  const { average, positions, x, y } = scoringTrend;

  useScrollProgress(sectionRef, (progress) => {
    if (!contours.current) return;
    const eased = 1 - (1 - clamp01(progress * 1.48)) ** 2;
    Array.from(contours.current.children).forEach((layer, index) => {
      const values = average.map((score, i) => {
        const wave = 38 + index * 34 + Math.sin(positions[i] * Math.PI * 3 + index * 0.55) * 17;
        return wave + (y(score) - wave) * eased;
      });
      layer.setAttribute("d", monotoneCurve(values, positions).path(x, (value) => value));
      layer.setAttribute("opacity", (index === 2 ? 1 : (1 - eased) * 0.54).toFixed(3));
    });
  }, { pinned: true });

  return (
    <svg className="yardage-trend-morph" viewBox="0 0 600 212" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <g ref={contours}>{[0, 1, 2, 3, 4].map((i) => <path key={i} vectorEffect="non-scaling-stroke" />)}</g>
    </svg>
  );
}

const stages = [
  { name: "Play", title: "Stay in the round.", detail: "Record on the course, even without a signal." },
  { name: "Record", title: "Keep what you played.", detail: "Log strokes, putts, greens and fairways as you go." },
  { name: "Understand", title: "See what changed.", detail: "Trace the trend back to the rounds behind it." },
  { name: "Practice", title: "Work on one shot.", detail: "Take one pattern from the round into a practice session." },
  { name: "Improve", title: "Play it again.", detail: "See how your next round compares." }
];
const lastStage = stages.length - 1;
const orbitNodes = stages.map((_, i) => {
  const angle = Math.PI + 0.48 + (Math.PI - 0.96) * i / lastStage;
  return { x: 500 + 528 * Math.cos(angle), y: 305 + 245 * Math.sin(angle) };
});
const orbitPath = `M ${orbitNodes[0].x} ${orbitNodes[0].y} A 528 245 0 0 1 ${orbitNodes[lastStage].x} ${orbitNodes[lastStage].y}`;

export function OrbitalLoop({ sectionRef, onInstall }: { sectionRef: RefObject<HTMLElement | null>; onInstall: () => void }) {
  const [active, setActive] = useState(0);
  const selectedByScroll = useRef(-1);
  const tabs = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const id = useId();
  const openRef = useMagnetic<HTMLAnchorElement>();
  const current = orbitNodes[active];

  useScrollProgress(sectionRef, (progress) => {
    const step = Math.min(lastStage, Math.floor(progress * stages.length));
    if (selectedByScroll.current === step || reduced) return;
    selectedByScroll.current = step;
    if (!tabs.current?.contains(document.activeElement)) setActive(step);
  }, { pinned: true });

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const next = {
      ArrowLeft: (active + lastStage) % stages.length,
      ArrowRight: (active + 1) % stages.length,
      Home: 0,
      End: lastStage
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
    (tabs.current?.children[next] as HTMLElement | undefined)?.focus({ preventScroll: true });
  }

  return (
    <div className="yardage-loop">
      <div className="yardage-orbit">
        <svg viewBox="0 0 1000 250" preserveAspectRatio="none" className="yardage-orbit__track" aria-hidden="true" focusable="false">
          <path d={orbitPath} />
          {active > 0 && (
            <path className="yardage-orbit__active" d={`M ${orbitNodes[0].x} ${orbitNodes[0].y} A 528 245 0 0 1 ${current.x} ${current.y}`} />
          )}
          {orbitNodes.map(({ x, y }, i) => <circle key={i} cx={x} cy={y} r={i === active ? 8 : 3} />)}
        </svg>
        <div ref={tabs} className="yardage-orbit__tabs" role="tablist" aria-label="The Pin loop" onKeyDown={onKeyDown}>
          {stages.map((stage, i) => (
            <button
              key={stage.name} id={`${id}-tab-${i}`} type="button" role="tab"
              tabIndex={active === i ? 0 : -1} aria-selected={active === i} aria-controls={`${id}-panel`}
              style={{ "--orbit-x": `${orbitNodes[i].x / 10}%`, "--orbit-y": `${orbitNodes[i].y / 2.5}%` } as CSSProperties}
              onClick={() => setActive(i)}
            >{stage.name}</button>
          ))}
        </div>
        <div className="yardage-orbit__panel" id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${active}`} tabIndex={0}>
          <div key={active}>
            <h3>{stages[active].title}</h3>
            <p>{stages[active].detail}</p>
          </div>
        </div>
      </div>
      <div className="yardage-loop__close">
        <p>Private, free, and works offline.</p>
        <div className="yardage-actions">
          <a ref={openRef} className="button button--primary yardage-primary" href="#home">Open app</a>
          <button className="yardage-glass yardage-secondary" type="button" onClick={onInstall}>
            <ArrowDownToLine size={17} aria-hidden="true" /> Install Pin
          </button>
        </div>
      </div>
    </div>
  );
}
