import { useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import type { HoleRecord, Round } from "../../domain/types";
import { getScoreToPar } from "../../stats/engine";
import { clamp01, useFinePointer, useReducedMotion, useScrollProgress } from "./motion";
import { relief } from "./relief";

/* -------------------------------------------------------------------------- */
/* 1. Interactive Topographic Relief + Pointer Field                          */
/* -------------------------------------------------------------------------- */

export function InteractiveRelief({
  stageRef,
  photoSrc,
  photoMobileSrc,
  desktop
}: {
  stageRef: RefObject<HTMLElement | null>;
  photoSrc: string;
  photoMobileSrc: string;
  desktop: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const photoRef = useRef<HTMLImageElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const fine = useFinePointer();

  useEffect(() => {
    const stage = stageRef.current;
    const svg = svgRef.current;
    const photo = photoRef.current;
    const glow = glowRef.current;
    if (!stage || !svg) return;

    if (reduced) {
      svg.style.transform = desktop ? "rotate(-20deg)" : "rotate(-16deg)";
      if (photo) photo.style.transform = "scale(1.04)";
      return;
    }

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let velX = 0;
    let velY = 0;
    let scrollY = 0;
    let raf = 0;

    function measureScroll() {
      if (!stage) return;
      const vh = window.innerHeight || 1;
      scrollY = clamp01(-stage.getBoundingClientRect().top / vh);
    }

    function tick() {
      const stiffness = 0.08;
      const damping = 0.78;
      velX = (velX + (targetX - curX) * stiffness) * damping;
      velY = (velY + (targetY - curY) * stiffness) * damping;
      curX += velX;
      curY += velY;

      const rot = desktop ? -20 + curX * 0.06 : -16;
      const shiftY = curY - scrollY * 42;
      svg!.style.transform = `translate3d(${curX.toFixed(2)}px, ${shiftY.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`;

      if (photo) {
        const photoY = scrollY * 28;
        const photoScale = 1.05 + scrollY * 0.04;
        photo.style.transform = `translate3d(${(curX * -0.22).toFixed(2)}px, ${photoY.toFixed(2)}px, 0) scale(${photoScale.toFixed(4)})`;
      }

      const settled =
        Math.abs(targetX - curX) < 0.08 &&
        Math.abs(targetY - curY) < 0.08 &&
        Math.abs(velX) < 0.05 &&
        Math.abs(velY) < 0.05;

      if (!settled) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    }

    function wake() {
      if (!raf) raf = requestAnimationFrame(tick);
    }

    function onScroll() {
      measureScroll();
      wake();
    }

    function onMove(event: PointerEvent) {
      if (!fine || event.pointerType !== "mouse" || !stage) return;
      const rect = stage.getBoundingClientRect();
      const nx = clamp01((event.clientX - rect.left) / rect.width) - 0.5;
      const ny = clamp01((event.clientY - rect.top) / rect.height) - 0.5;
      targetX = nx * 40;
      targetY = ny * 26;
      if (glow) {
        glow.style.opacity = "1";
        glow.style.transform = `translate3d(${(event.clientX - rect.left - 240).toFixed(1)}px, ${(event.clientY - rect.top - 240).toFixed(1)}px, 0)`;
      }
      wake();
    }

    function onLeave() {
      targetX = 0;
      targetY = 0;
      if (glow) glow.style.opacity = "0";
      wake();
    }

    measureScroll();
    wake();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    stage.addEventListener("pointermove", onMove, { passive: true });
    stage.addEventListener("pointerleave", onLeave, { passive: true });

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(raf);
    };
  }, [stageRef, desktop, reduced, fine]);

  return (
    <div className="yardage-relief" aria-hidden="true">
      <picture className="yardage-relief__photo-wrap">
        <source media="(max-width: 767px)" srcSet={photoMobileSrc} />
        <img
          ref={photoRef}
          className="yardage-relief__photo"
          src={photoSrc}
          alt=""
          width={1440}
          height={810}
          fetchPriority="high"
          decoding="async"
        />
      </picture>
      <div className="yardage-relief__scrim" />
      <div ref={glowRef} className="yardage-relief__glow" />
      <svg ref={svgRef} viewBox="0 0 840 960" preserveAspectRatio="xMidYMid slice" focusable="false">
        <g fill="none" stroke="currentColor" strokeLinecap="round">
          {relief.map(({ level, path }, i) => (
            <path
              key={level}
              d={path}
              opacity={i % 4 === 0 ? 0.64 : 0.28}
              strokeWidth={i % 4 === 0 ? 1.5 : 0.95}
            />
          ))}
        </g>
      </svg>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Scroll-Linked Morph: 9-Hole Scorecard -> Round Signature                */
/* -------------------------------------------------------------------------- */

export function ScorecardToSignatureMorph({
  sectionRef,
  holes,
  selectedHole
}: {
  sectionRef: RefObject<HTMLElement | null>;
  holes: readonly HoleRecord[];
  selectedHole: number;
}) {
  const pathRef = useRef<SVGPathElement>(null);
  const midRef = useRef<SVGPathElement>(null);
  const innerRef = useRef<SVGPathElement>(null);
  const nodesRef = useRef<SVGGElement>(null);
  const progressRef = useRef(0.65);

  const offsets = useMemo(
    () =>
      holes.slice(0, 9).map((h) => {
        if (h.score === null || h.par === null) return 0;
        return Math.max(-3, Math.min(3, h.score - h.par));
      }),
    [holes]
  );

  function renderMorph(raw: number) {
    const t = clamp01((raw - 0.1) / 0.65);
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const count = offsets.length || 9;
    const cx = 210;
    const cy = 62;
    const pts: [number, number][] = [];
    const midPts: [number, number][] = [];
    const innerPts: [number, number][] = [];

    for (let i = 0; i < count; i++) {
      const diff = offsets[i] ?? 0;
      const u = i / (count - 1);
      // Smooth curvature bend from flat 9-hole line (eased=0) to full 360° Round Signature (eased=1)
      // At eased -> 0, points lie cleanly along x = 36..384, y = cy - diff * 10
      // As eased -> 1, the line curls symmetrically into concentric radial rings centered at (cx, cy)
      const chordSpan = 348 * (1 - eased * 0.84);
      const bendAngle = (u - 0.5) * Math.PI * 2 * eased;
      const rOuter = 40 + diff * 4.5;
      const rMid = 29 + diff * 3.4;
      const rInner = 18 + diff * 2.2;

      const flatX = cx + (u - 0.5) * chordSpan;
      const flatY = cy - diff * 10 * (1 - eased);

      const ringX = cx + Math.sin(bendAngle) * rOuter;
      const ringY = cy - Math.cos(bendAngle) * rOuter;
      pts.push([
        flatX * (1 - eased) + ringX * eased,
        flatY * (1 - eased) + ringY * eased
      ]);

      midPts.push([
        flatX * (1 - eased) + (cx + Math.sin(bendAngle) * rMid) * eased,
        cy * (1 - eased) + (cy - Math.cos(bendAngle) * rMid) * eased
      ]);
      innerPts.push([
        flatX * (1 - eased) + (cx + Math.sin(bendAngle) * rInner) * eased,
        cy * (1 - eased) + (cy - Math.cos(bendAngle) * rInner) * eased
      ]);
    }

    function smoothPath(points: [number, number][], closeAt: number) {
      if (!points.length) return "";
      const closed = closeAt > 0.68;
      const list = closed ? [...points, points[0]] : points;
      let d = `M${list[0][0].toFixed(1)} ${list[0][1].toFixed(1)}`;
      for (let i = 0; i < list.length - 1; i++) {
        const [x0, y0] = list[i];
        const [x1, y1] = list[i + 1];
        const mx = ((x0 + x1) / 2).toFixed(1);
        const my = ((y0 + y1) / 2).toFixed(1);
        d += ` Q${x0.toFixed(1)} ${y0.toFixed(1)} ${mx} ${my}`;
      }
      const last = list[list.length - 1];
      d += ` L${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
      return d;
    }

    if (pathRef.current) pathRef.current.setAttribute("d", smoothPath(pts, eased));
    if (midRef.current) {
      midRef.current.setAttribute("d", smoothPath(midPts, eased));
      midRef.current.setAttribute("opacity", (0.2 + eased * 0.5).toFixed(2));
    }
    if (innerRef.current) {
      innerRef.current.setAttribute("d", smoothPath(innerPts, eased));
      innerRef.current.setAttribute("opacity", (0.14 + eased * 0.42).toFixed(2));
    }
    if (nodesRef.current) {
      const circles = nodesRef.current.children;
      for (let i = 0; i < circles.length && i < pts.length; i++) {
        const circle = circles[i] as SVGCircleElement;
        circle.setAttribute("cx", pts[i][0].toFixed(1));
        circle.setAttribute("cy", pts[i][1].toFixed(1));
      }
    }
  }

  useScrollProgress(sectionRef, (progress) => {
    progressRef.current = progress;
    renderMorph(progress);
  });

  useEffect(() => {
    renderMorph(progressRef.current);
  }, [offsets]);

  return (
    <div className="yardage-morph-strip" aria-hidden="true">
      <svg viewBox="0 0 420 124" className="yardage-morph-svg" focusable="false">
        <line x1="36" y1="62" x2="384" y2="62" className="yardage-morph-baseline" />
        <path ref={innerRef} className="yardage-morph-trace yardage-morph-trace--secondary" />
        <path ref={midRef} className="yardage-morph-trace yardage-morph-trace--secondary" />
        <path ref={pathRef} className="yardage-morph-trace" />
        <g ref={nodesRef}>
          {offsets.map((_, i) => (
            <circle
              key={i}
              cx={36 + (i / 8) * 348}
              cy={62}
              r={i === selectedHole ? 5.2 : 3.2}
              className={i === selectedHole ? "yardage-morph-node yardage-morph-node--active" : "yardage-morph-node"}
            />
          ))}
        </g>
      </svg>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Scroll-Linked Morph: Contours -> Performance Trend Curve                */
/* -------------------------------------------------------------------------- */

export function ContoursToChartMorph({
  sectionRef,
  rounds
}: {
  sectionRef: RefObject<HTMLElement | null>;
  rounds: readonly Round[];
}) {
  const layersRef = useRef<SVGGElement>(null);

  const normalizedScores = useMemo(() => {
    const sample = rounds.slice(-18);
    const values = sample.map((r) => getScoreToPar(r) ?? 4);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = Math.max(1, max - min);
    return values.map((v) => (v - min) / span);
  }, [rounds]);

  useScrollProgress(sectionRef, (raw) => {
    const group = layersRef.current;
    if (!group) return;
    const t = clamp01((raw - 0.1) / 0.65);
    const eased = 1 - Math.pow(1 - t, 3);
    const count = normalizedScores.length;
    const paths = group.children;

    for (let layer = 0; layer < paths.length; layer++) {
      const spread = (layer - 2) * 14;
      const phase = layer * 0.72;
      let d = "";
      for (let i = 0; i < count; i++) {
        const u = i / Math.max(1, count - 1);
        const x = 16 + u * 348;
        // Contour wave state (t = 0)
        const contourY = 48 + spread + Math.sin(u * Math.PI * 2.6 + phase) * 14 + Math.cos(u * Math.PI * 1.3) * 6;
        // Actual round scoring curve state (t = 1)
        const chartY = 20 + normalizedScores[i] * 56;
        const y = contourY + (chartY - contourY) * eased;
        d += i === 0 ? `M${x.toFixed(1)} ${y.toFixed(1)}` : ` L${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      const el = paths[layer] as SVGPathElement;
      el.setAttribute("d", d);
      const isPrimary = layer === 2;
      const opacity = isPrimary ? 0.55 + eased * 0.45 : Math.max(0.08, (0.36 - Math.abs(layer - 2) * 0.08) * (1 - eased * 0.72));
      el.setAttribute("opacity", opacity.toFixed(2));
    }
  });

  return (
    <div className="yardage-morph-strip" aria-hidden="true">
      <svg viewBox="0 0 380 96" className="yardage-morph-svg" focusable="false">
        <g ref={layersRef} fill="none">
          {[0, 1, 2, 3, 4].map((layer) => (
            <path
              key={layer}
              className={layer === 2 ? "yardage-morph-trace yardage-morph-trace--positive" : "yardage-morph-trace yardage-morph-trace--secondary"}
              d="M16 48 L364 48"
            />
          ))}
        </g>
      </svg>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Scroll-Linked Bridge: Round Pattern -> Practice Focus                   */
/* -------------------------------------------------------------------------- */

export function FocusBridgeMorph({
  sectionRef,
  active
}: {
  sectionRef: RefObject<HTMLElement | null>;
  active: boolean;
}) {
  const lineRef = useRef<SVGPathElement>(null);
  const pulseRef = useRef<SVGCircleElement>(null);

  useScrollProgress(sectionRef, (raw) => {
    const t = clamp01((raw - 0.14) / 0.58);
    if (lineRef.current) {
      const length = 310;
      lineRef.current.style.strokeDashoffset = (length * (1 - t)).toFixed(1);
    }
    if (pulseRef.current) {
      const x = 36 + t * 308;
      const y = 38 - Math.sin(t * Math.PI) * 16;
      pulseRef.current.setAttribute("cx", x.toFixed(1));
      pulseRef.current.setAttribute("cy", y.toFixed(1));
      pulseRef.current.setAttribute("opacity", (0.3 + t * 0.7).toFixed(2));
    }
  });

  return (
    <div className="yardage-morph-strip yardage-morph-strip--compact" aria-hidden="true">
      <svg viewBox="0 0 380 68" className="yardage-morph-svg" focusable="false">
        <path d="M36 38 Q190 6 344 38" className="yardage-morph-baseline" />
        <path
          ref={lineRef}
          d="M36 38 Q190 6 344 38"
          className="yardage-morph-trace"
          strokeDasharray="310"
          strokeDashoffset="310"
        />
        <circle cx="36" cy="38" r="5" className="yardage-morph-node" />
        <circle cx="344" cy="38" r={active ? 6.5 : 5} className="yardage-morph-node yardage-morph-node--active" />
        <circle ref={pulseRef} cx="36" cy="38" r="4" className="yardage-morph-pulse" />
      </svg>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Interactive Arc / Orbital Selector: Play -> Record -> Understand -> ... */
/* -------------------------------------------------------------------------- */

export interface LoopStage {
  readonly id: string;
  readonly index: string;
  readonly label: string;
  readonly headline: string;
  readonly detail: string;
  readonly metric: string;
}

export const LOOP_STAGES: readonly LoopStage[] = [
  {
    id: "play",
    index: "01",
    label: "Play",
    headline: "Stay in the round.",
    detail: "Take Pin onto the course with one-handed controls built for bright sun and zero reception.",
    metric: "100% offline"
  },
  {
    id: "record",
    index: "02",
    label: "Record",
    headline: "Log only what matters.",
    detail: "Enter a score in three taps, even when par is unknown. Missing stats stay unknown, never zero.",
    metric: "Under 8 sec / hole"
  },
  {
    id: "understand",
    index: "03",
    label: "Understand",
    headline: "Read the honest denominator.",
    detail: "Scrub across rounds, compare courses, and inspect the exact rounds behind every scoring shift.",
    metric: "40 sample rounds"
  },
  {
    id: "practice",
    index: "04",
    label: "Practice",
    headline: "Train one pattern at a time.",
    detail: "Turn a real on-course miss into an immutable drill session with repeatable targets and records.",
    metric: "6 drill protocols"
  },
  {
    id: "improve",
    index: "05",
    label: "Improve",
    headline: "Verify it on the next card.",
    detail: "Bring practice results back to the course and watch your Round Signature evolve over time.",
    metric: "Closed loop"
  }
];

export function OrbitalLoop({ desktop }: { desktop: boolean }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const panelId = useId();

  function selectStage(next: number) {
    const clamped = (next + LOOP_STAGES.length) % LOOP_STAGES.length;
    setActiveIndex(clamped);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      selectStage(activeIndex + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      selectStage(activeIndex - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      selectStage(0);
    } else if (event.key === "End") {
      event.preventDefault();
      selectStage(LOOP_STAGES.length - 1);
    }
  }

  function onTouchStart(event: React.TouchEvent) {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  }

  function onTouchEnd(event: React.TouchEvent) {
    if (touchStartX.current === null) return;
    const dx = (event.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) > 36) {
      selectStage(activeIndex + (dx < 0 ? 1 : -1));
    }
  }

  // Geometry for the semi-circular orbital arc (viewBox 0 0 640 210)
  const cx = 320;
  const cy = 228;
  const rx = 276;
  const ry = 188;
  const startAngle = Math.PI * 1.12;
  const endAngle = Math.PI * 1.88;

  const nodes = LOOP_STAGES.map((stage, i) => {
    const u = i / (LOOP_STAGES.length - 1);
    const angle = startAngle + (endAngle - startAngle) * u;
    return {
      ...stage,
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
      u
    };
  });

  const activeNode = nodes[activeIndex];
  const arcPath = `M ${nodes[0].x.toFixed(1)} ${nodes[0].y.toFixed(1)} A ${rx} ${ry} 0 0 1 ${nodes[4].x.toFixed(1)} ${nodes[4].y.toFixed(1)}`;
  const activeArcPath =
    activeIndex === 0
      ? ""
      : `M ${nodes[0].x.toFixed(1)} ${nodes[0].y.toFixed(1)} A ${rx} ${ry} 0 0 1 ${activeNode.x.toFixed(1)} ${activeNode.y.toFixed(1)}`;

  return (
    <div className="yardage-orbital" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {desktop && (
        <div className="yardage-orbital__arc-wrap" aria-hidden="true">
          <svg viewBox="0 0 640 190" className="yardage-orbital__svg" focusable="false">
            <path d={arcPath} className="yardage-orbital__track" />
            {activeArcPath && <path d={activeArcPath} className="yardage-orbital__active-arc" />}
            {nodes.map((node, i) => (
              <g key={node.id}>
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={i === activeIndex ? 8 : 4.5}
                  className={i <= activeIndex ? "yardage-orbital__dot yardage-orbital__dot--lit" : "yardage-orbital__dot"}
                />
                {i === activeIndex && (
                  <circle cx={node.x} cy={node.y} r="16" className="yardage-orbital__halo" />
                )}
              </g>
            ))}
          </svg>
        </div>
      )}

      <div
        className="yardage-orbital__tabs"
        role="tablist"
        aria-label="The Pin loop stages"
        onKeyDown={onKeyDown}
      >
        {LOOP_STAGES.map((stage, i) => {
          const selected = i === activeIndex;
          return (
            <button
              key={stage.id}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              className={selected ? "yardage-orbital__tab yardage-orbital__tab--active" : "yardage-orbital__tab"}
              onClick={() => selectStage(i)}
            >
              <span className="yardage-orbital__index">{stage.index}</span>
              <strong>{stage.label}</strong>
            </button>
          );
        })}
      </div>

      <div
        key={activeNode.id}
        id={panelId}
        role="tabpanel"
        aria-live="polite"
        className="yardage-orbital__panel"
      >
        <div className="yardage-orbital__panel-copy">
          <h3>{activeNode.headline}</h3>
          <p>{activeNode.detail}</p>
        </div>
        <div className="yardage-orbital__panel-meta">
          <span className="yardage-orbital__step">Stage {activeNode.index} of 05</span>
          <strong>{activeNode.metric}</strong>
        </div>
      </div>
    </div>
  );
}
