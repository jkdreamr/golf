import { useMemo, useState } from "react";
import type { HoleRecord, Round } from "../../domain/types";
import { formatDate } from "../common";
import { Button } from "../ui/primitives";
import { summarizePerformance } from "../../stats/engine";

const tau = Math.PI * 2;
const center = 160;
const dataFields = ["score", "putts", "greenInRegulation", "penalties"] as const;
const bound = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const angleAt = (fraction: number) => fraction * tau - Math.PI / 2;
const pointAt = (angle: number, radius: number) => [center + Math.cos(angle) * radius, center + Math.sin(angle) * radius] as const;
const pathFor = (points: ReadonlyArray<readonly [number, number]>) => points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`).join("");

export function signatureGeometry(holes: readonly HoleRecord[], thumbnail = false) {
  const stations = holes.map((hole) => {
    const known = hole.played && dataFields.some((field) => hole[field] !== null);
    const relative = known && hole.score !== null && hole.par !== null ? bound(hole.score - hole.par, -5, 8) : null;
    return {
      known, relative,
      score: known && hole.score !== null ? 3.4 * Math.sqrt(hole.score) : 0,
      putts: known && hole.putts !== null ? 3 * Math.log2(hole.putts + 1) + 1.4 : 0,
      green: known && hole.greenInRegulation !== null ? hole.greenInRegulation ? .67 : -.67 : 0,
      penalty: known && hole.penalties !== null ? 2.6 * Math.log2(hole.penalties + 1) + .8 : 0
    };
  });
  if (!stations.some((station) => station.known)) return null;
  const bands = thumbnail ? [0, 2, 5, 8] : [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const steps = holes.length * 12;
  const contours = bands.map((band) => {
    const coil: [number, number][] = [];
    const ribbon: [number, number][] = [];
    for (let sample = 0; sample <= steps; sample++) {
      const progress = sample / steps;
      const station = sample / 12;
      const a = stations[Math.floor(station) % stations.length];
      const b = stations[Math.ceil(station) % stations.length];
      const t = (1 - Math.cos(Math.PI * (station % 1))) / 2;
      const angle = angleAt(progress);
      const height = (value: typeof a) => value.score * (1.8 + (8 - band) * .12)
        + (value.relative ?? 0) * (band < 4 ? .85 : 2.25)
        + value.putts * Math.sin(angle + band * .34)
        + value.green * Math.cos(2 * angle - band * .16) * 7
        + value.penalty * Math.cos(3 * angle + band * .22);
      const elevation = height(a) * (1 - t) + height(b) * t;
      const radius = bound(17 + band * 11 + elevation, 6, 135);
      coil.push([...pointAt(angle, radius)]);
      ribbon.push([31 + 258 * progress, 128 + band * 9 + elevation * .24]);
    }
    return { d: pathFor(coil), from: pathFor(ribbon), heavy: band % 2 === 0 };
  });
  const marks = stations.map((station, index) => {
    const fraction = index / stations.length;
    const angle = angleAt(fraction);
    const inner = pointAt(angle, station.known ? 136 : 145);
    const edge = pointAt(angle, 149);
    return { known: station.known, inner, edge };
  });
  return { contours, marks };
}

async function exportArtwork(round: Round, geometry: NonNullable<ReturnType<typeof signatureGeometry>>) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1080;
  const brush = canvas.getContext("2d");
  if (!brush) throw new Error("Image export is unavailable.");
  const paper = "#ffffff";
  const ink = "#000000";
  const contourInk = "#56565c";
  const separator = "#c6c6c8";
  brush.fillStyle = paper;
  brush.fillRect(0, 0, 1080, 1080);
  brush.fillStyle = ink;
  brush.font = "600 32px system-ui, sans-serif";
  brush.fillText("Pin", 72, 100);
  brush.textAlign = "right";
  brush.font = "500 25px system-ui, sans-serif";
  brush.fillText(formatDate(round.startedAt), 1008, 100);
  brush.textAlign = "left";
  brush.strokeStyle = separator;
  brush.lineWidth = 2;
  brush.beginPath();
  brush.moveTo(72, 136);
  brush.lineTo(1008, 136);
  brush.moveTo(72, 880);
  brush.lineTo(1008, 880);
  brush.stroke();
  brush.save();
  brush.translate(190, 149);
  brush.scale(700 / 320, 700 / 320);
  for (const contour of geometry.contours) {
    brush.globalAlpha = contour.heavy ? .95 : .56;
    brush.strokeStyle = contourInk;
    brush.lineWidth = contour.heavy ? 1.4 : .8;
    brush.stroke(new Path2D(contour.d));
  }
  brush.globalAlpha = 1;
  for (const mark of geometry.marks) {
    brush.strokeStyle = mark.known ? ink : separator;
    brush.lineWidth = mark.known ? 1.6 : 1;
    brush.stroke(new Path2D(pathFor([mark.inner, mark.edge])));
  }
  brush.restore();
  const summary = summarizePerformance([round]);
  brush.fillStyle = ink;
  brush.font = "650 46px system-ui, sans-serif";
  brush.fillText(round.courseName, 72, 947, 936);
  brush.font = "500 28px system-ui, sans-serif";
  brush.fillText([
    summary.scoring.recorded ? `${summary.scoring.total} strokes` : undefined, `${summary.holesPlayed} ${summary.holesPlayed === 1 ? "hole" : "holes"} played`
  ].filter(Boolean).join(" · "), 72, 1000, 936);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Image export is unavailable.")), "image/png"));
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `pin-${round.courseName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "round"}-signature.png`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function SignatureArtwork({ round, selected = -1, onSelect, animate = false, size = 400, decorative = false }: {
  round: Round; selected?: number; onSelect?: (index: number) => void; animate?: boolean; size?: 48 | 400; decorative?: boolean;
}) {
  const geometry = useMemo(() => signatureGeometry(round.holes, size === 48), [round.holes, size]);
  const [failed, setFailed] = useState(false);
  if (!geometry || (round.tournamentMode && round.status !== "complete")) return null;
  const showMotion = animate && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const active = geometry.marks[selected];
  const svg = <svg className="play-signature__art" width={size} height={size} viewBox="0 0 320 320"
    aria-hidden={decorative || undefined} role={decorative ? undefined : "img"}
    aria-label={decorative ? undefined : size === 48 ? "Round signature thumbnail" : "Round Signature contour artwork. Select a scorecard hole to trace its position."}
    onClick={size > 48 && onSelect ? (event) => {
      const rect = event.currentTarget.getBoundingClientRect();
      const angle = Math.atan2(event.clientY - rect.top - rect.height / 2, event.clientX - rect.left - rect.width / 2);
      const slot = ((angle + Math.PI / 2 + tau) % tau) / tau;
      onSelect(Math.round(slot * geometry.marks.length) % geometry.marks.length);
    } : undefined}>
    <g className="play-signature__contours">{geometry.contours.map(({ d, from, heavy }, i) =>
      <path key={i} d={d} strokeWidth={size === 48 ? 4.2 : heavy ? 1.5 : .9} opacity={size === 48 || heavy ? 1 : .61}>
        {showMotion && <animate attributeName="d" from={from} to={d} dur=".32s" calcMode="spline" keyTimes="0;1" keySplines=".23 1 .32 1" />}
      </path>
    )}</g>
    {size > 48 && <g className="play-signature__marks">
      {geometry.marks.map((mark, index) => {
        const to = pathFor([mark.inner, mark.edge]);
        const x = 31 + 258 * index / geometry.marks.length;
        return <path key={index} d={to} data-known={mark.known}>
          {showMotion && <animate attributeName="d" from={pathFor([[x, 126], [x, 207]])} to={to} dur=".32s" calcMode="spline" keyTimes="0;1" keySplines=".23 1 .32 1" />}
        </path>;
      })}
      {active && <circle cx={active.edge[0]} cy={active.edge[1]} r={3.2} />}
    </g>}
  </svg>;
  if (size === 48) return svg;
  return <figure className="play-signature" data-completing={showMotion}>
    {svg}
    <figcaption>
      <span>Round Signature</span>
      <Button tone="quiet" onClick={() => {
        setFailed(false);
        void exportArtwork(round, geometry).catch(() => setFailed(true));
      }}>Save PNG</Button>
    </figcaption>
    {failed && <p role="status" className="form-error">Could not save the image. Try again.</p>}
  </figure>;
}
