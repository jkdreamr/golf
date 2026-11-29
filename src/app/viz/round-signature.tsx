import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Round } from "../../domain/types";
import { hidesUnfinishedTournamentStats } from "../../domain/round-privacy";
import { summarizePerformance } from "../../stats/engine";
import { formatDate } from "../common";
import { signatureFacts } from "./data";
import { ShareImage } from "./share-image";
import { svgPoint, useScrub } from "./scrub";
import { VizData } from "./viz-data";
import "./viz.css";

const tau = Math.PI * 2;
const center = 180;
const parRadius = 103;
const bearings = { left: -.27, right: .27, short: 0, long: 0, other: 0 };
const at = (angle: number, r: number) => [center + Math.sin(angle) * r, center - Math.cos(angle) * r];
const coord = (angle: number, radius: number) => at(angle, radius).map((value) => value.toFixed(2)).join(" ");

export function signatureSectors(round: Round) {
  const step = tau / round.holes.length;
  return round.holes.map((hole, i) => {
    const facts = signatureFacts(hole);
    const angle = i * step;
    const radius = facts.relative === null ? 80 :
      parRadius + Math.sign(facts.relative) * 29 * (1 - Math.exp(-Math.abs(facts.relative) / 2));
    const inner = 57;
    const outer = facts.putts === null ? [] : Array.from({ length: Math.min(facts.putts, 6) }, (_, j) => radius - 10 - j * 5);
    const half = step * .43;
    const peak = angle + step * (facts.miss ? bearings[facts.miss] : 0);
    const cap = facts.miss === "short" ? .20 : facts.miss === "long" ? .54 : .36;
    const arch = (r: number, base: number) =>
      `M${coord(angle - half, base)}Q${coord(peak - half * cap, r + 7)} ${coord(peak, r)}Q${coord(peak + half * cap, r + 7)} ${coord(angle + half, base)}`;
    const known = facts.score !== null || facts.putts !== null || facts.miss !== null;
    return {
      ...facts, number: hole.number, known, angle,
      edge: facts.relative !== null ? arch(radius, parRadius - 9) : null,
      spine: facts.relative === null && known ? arch(radius, radius - 5) : null,
      contours: outer.map((r) => arch(r, Math.max(inner - 4, r - 13))),
      tip: facts.miss ? at(peak, facts.miss === "short" ? 137 : facts.miss === "long" ? 153 : 145) : null,
      baseline: `M${coord(angle - half, parRadius)}A${parRadius} ${parRadius} 0 0 1 ${coord(angle + half, parRadius)}`,
      highlight: `M${coord(angle - step / 2, 47)}L${coord(angle - step / 2, 168)}A168 168 0 0 1 ${coord(angle + step / 2, 168)}L${coord(angle + step / 2, 47)}A47 47 0 0 0 ${coord(angle - step / 2, 47)}Z`,
      label: at(angle, 166)
    };
  });
}

const signed = (value: number) => value === 0 ? "Even par" : value > 0 ? `+${value} to par` : `−${-value} to par`;

function ReceiptTitle({ title }: { title: string }) {
  const ref = useRef<SVGTextElement>(null);
  const [fitted, setFitted] = useState(title);
  useLayoutEffect(() => {
    const text = ref.current;
    if (!text || text.getComputedTextLength() <= 472) return;
    const letters = Array.from(title);
    let min = 0, max = letters.length;
    while (max - min > 1) {
      const mid = (min + max) >> 1;
      text.textContent = letters.slice(0, mid).join("") + "…";
      if (text.getComputedTextLength() <= 472) min = mid;
      else max = mid;
    }
    text.textContent = title;
    setFitted(letters.slice(0, min).join("") + "…");
  }, [title]);
  return <text ref={ref} x="32" y="112" fontSize="28" fontWeight="640">{fitted}</text>;
}

function RoundReceipt({ round, sectors }: { round: Round; sectors: ReturnType<typeof signatureSectors> }) {
  const { scoring } = summarizePerformance([round]);
  return <ShareImage title="Round Receipt" filename="pin-round-receipt.png" fields={[
    { id: "course", label: "Course Name" },
    { id: "date", label: "Round Date" },
    ...(scoring.recorded ? [{ id: "score", label: "Stroke Total" }] : []),
    { id: "signature", label: "Signature (Hole Scores, Putts and Misses)" }
  ]}>
    {(included) => <g fill="#19372d">
      {included.has("course") ? <ReceiptTitle key={round.courseName} title={round.courseName} /> :
        <text x="32" y="112" fontSize="28" fontWeight="640">Golf Round</text>}
      {included.has("date") && <text x="32" y="140" fontSize="17">{formatDate(round.startedAt)}</text>}
      {included.has("signature") && <g transform="translate(99 113) scale(.95)" fill="none">
        {sectors.map(({ number, relative, edge, spine, contours, baseline, tip }) => <g key={number}>
          <path d={baseline} stroke="#9ca99d" />
          {(edge || spine) && <path d={edge ?? spine ?? undefined} strokeWidth="2.4"
            stroke={relative === null || relative === 0 ? "#19372d" : relative < 0 ? "#1d5b87" : "#984a31"} />}
          {contours.map((d) => <path d={d} key={d} stroke="#557565" />)}
          {tip && <circle cx={tip[0]} cy={tip[1]} r="2" fill="#19372d" />}
        </g>)}
      </g>}
      <path d="M32 472H508" stroke="#6c776c" />
      <text x="32" y="510" fontSize="18">{scoring.recorded}/{round.holeCount} Holes Scored</text>
      {included.has("score") && <text x="508" y="510" fontSize="18" textAnchor="end">{scoring.total} Strokes</text>}
    </g>}
  </ShareImage>;
}

export interface RoundSignatureProps {
  round: Round;
  selected?: number;
  onSelect?: (index: number) => void;
  animate?: boolean;
  size?: 48 | 400 | 600;
  decorative?: boolean;
}

export function RoundSignature({ round, selected, onSelect, animate = false, size = 400, decorative = false }: RoundSignatureProps) {
  const sectors = useMemo(() => signatureSectors(round), [round]);
  const [localIndex, setLocalIndex] = useState<number | null>(null);
  const lastKnown = sectors.reduce((last, sector, i) => sector.known ? i : last, 0);
  const index = selected !== undefined && selected >= 0 ? selected : localIndex ?? lastKnown;
  const activeIndex = Math.max(0, Math.min(index, sectors.length - 1));
  const current = sectors[activeIndex];
  const thumb = size === 48;
  const scrub = useScrub(sectors.length, activeIndex, (next) => {
    if (next === activeIndex && (selected ?? -1) >= 0) return;
    setLocalIndex(next);
    onSelect?.(next);
  });
  if (round.aggregate || hidesUnfinishedTournamentStats(round) || (round.tournamentMode && round.status !== "complete") ||
      !sectors.some(({ known }) => known)) return null;
  const scored = sectors.filter(({ relative }) => relative !== null).length;
  const describe = `Hole ${current.number}: ${current.relative === null ? "No par reading" : signed(current.relative)} · ${current.putts ?? "—"} putts`;
  const svg = <svg className="viz-signature__art play-signature__art" data-thumb={thumb || undefined} width={size} height={size} viewBox="0 0 360 360"
    aria-hidden={decorative || undefined} role={decorative ? undefined : "img"}
    aria-label={decorative ? undefined : thumb ? "Round signature thumbnail" : "Round Signature contour artwork"}
    {...(thumb ? {} : scrub.surface((event) => {
      const p = svgPoint(event);
      if (!p) return null;
      const dx = p.x - center, dy = p.y - center;
      if (Math.hypot(dx, dy) < 46) return null;
      return Math.round(((Math.atan2(dx, -dy) + tau) % tau) / tau * sectors.length) % sectors.length;
    }))}>
    {!thumb && <path d={current.highlight} className="viz-signature__selection" />}
    {sectors.map((sector, i) => <g key={sector.number} data-known={sector.known || undefined}
      data-score={sector.relative === null ? undefined : sector.relative > 0 ? "over" : sector.relative < 0 ? "under" : "even"}
      data-selected={!thumb && activeIndex === i || undefined} data-reveal={!thumb && animate && sector.known || undefined}
      style={animate ? {
        "--viz-from-x": `${center + ((i % 9) - 4) * 23 - sector.label[0]}px`,
        "--viz-from-y": `${center + (i < 9 ? -13 : 13) - sector.label[1]}px`
      } as CSSProperties : undefined}>
      <path d={sector.baseline} className="viz-signature__baseline" />
      {sector.edge && <path d={sector.edge} className="viz-signature__edge" />}
      {sector.spine && <path d={sector.spine} className="viz-signature__unpaired" />}
      {!thumb && sector.contours.map((d) => <path key={d} d={d} className="viz-signature__contour" />)}
      {!thumb && sector.tip && <circle cx={sector.tip[0]} cy={sector.tip[1]} r="1.9" className="viz-signature__tip" />}
      {!thumb && <text x={sector.label[0]} y={sector.label[1]} dominantBaseline="central" textAnchor="middle">{sector.number}</text>}
    </g>)}
    {!thumb && <g className="viz-signature__center" textAnchor="middle">
      <text x={center} y={center - 4}>Hole {current.number}</text>
      <text x={center} y={center + 17}>{current.relative === null ? "—" : current.relative === 0 ? "E" : current.relative > 0 ? `+${current.relative}` : `−${-current.relative}`}</text>
    </g>}
  </svg>;
  if (thumb) return svg;
  return <div className="viz-signature">
    <figure className="viz-signature__control" style={{ maxWidth: size }}>
      {svg}<input {...scrub.range("Select signature hole", describe, 1)} />
      <figcaption>
        <span><strong>{describe}</strong>{current.miss ? ` · Miss ${current.miss}` : ""}</span>
      </figcaption>
    </figure>
    <p className="viz-legend">{scored}/{sectors.length} holes</p>
    {round.status === "complete" && <RoundReceipt key={round.id} round={round} sectors={sectors} />}
    <VizData label="Signature data">
      <table><caption>{round.courseName} · {formatDate(round.startedAt)}</caption>
        <thead><tr><th scope="col">Hole</th><th scope="col">Score</th><th scope="col">Par</th><th scope="col">Putts</th><th scope="col">Miss</th></tr></thead>
        <tbody>{sectors.map(({ number, score, par, putts, miss }) => <tr key={number}>
          <th scope="row">{number}</th><td>{score ?? "—"}</td><td>{par ?? "—"}</td><td>{putts ?? "—"}</td><td>{miss ?? "—"}</td>
        </tr>)}</tbody>
      </table>
    </VizData>
  </div>;
}
