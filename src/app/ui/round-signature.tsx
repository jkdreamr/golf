import type { HoleRecord } from "../../domain/types";

type SignatureHole = Pick<HoleRecord, "number" | "played" | "score" | "par" | "putts" | "greenInRegulation">;
const tau = Math.PI * 2;
const clamp = (n: number, range: number) => Math.max(-range, Math.min(range, n));

export function contourFingerprint(holes: readonly SignatureHole[], key = "") {
  const known = holes.some(({ played, score, par, putts, greenInRegulation }) => played &&
    ((score !== null && par !== null) || putts !== null || greenInRegulation !== null));
  if (!known) return [];
  const seed = [...key].reduce((hash, letter) => Math.imul(hash ^ letter.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const phase = seed / 2 ** 32 * tau;
  const readings = holes.map(({ played, score, par, putts, greenInRegulation }) => {
    const relative = played && score !== null && par !== null ? clamp(score - par, 5) : 0;
    return {
      height: relative * 4 + (played && putts !== null ? (clamp(putts, 6) - 2) * 1.5 : 0),
      lean: played && greenInRegulation !== null ? greenInRegulation ? 3 : -3 : 0
    };
  });
  return Array.from({ length: 7 }, (_, level) => {
    const points = Array.from({ length: 96 }, (_, i) => {
      const theta = tau * i / 96;
      const station = i * readings.length / 96;
      const a = readings[Math.floor(station)], b = readings[Math.ceil(station) % readings.length];
      const t = (1 - Math.cos((station % 1) * Math.PI)) / 2;
      const height = a.height + (b.height - a.height) * t;
      const lean = a.lean + (b.lean - a.lean) * t;
      const ridge = Math.cos(3 * theta + phase) * 5 + Math.sin(5 * theta - phase) * 3 + Math.sin(theta + phase) * 6;
      const radius = 16 + level * 5.25 + (.28 + level * .055) * (height + ridge) + lean * Math.sin(theta + level * .16) * .65;
      return [64 + radius * Math.cos(theta), 64 + radius * Math.sin(theta) * .94];
    });
    const xy = (x: number, y: number) => x.toFixed(2) + " " + y.toFixed(2);
    const mid = ([x,y]: number[], [a,b]: number[]) => xy((x+a)/2, (y+b)/2);
    return "M" + mid(points.at(-1)!, points[0]) + points.map(([x,y], i) =>
      "Q" + xy(x,y) + " " + mid(points[i], points[(i + 1) % points.length])).join("") + "Z";
  });
}

export function RoundSignature({ holes, roundId, size = 400, decorative = false }: { holes: readonly SignatureHole[]; roundId?: string; size?: number; decorative?: boolean }) {
  const paths = contourFingerprint(holes, roundId);
  if (!paths.length) return null;
  const thumb = size <= 48;
  return <svg className="round-signature" width={size} height={size} viewBox="0 0 128 128" aria-hidden={decorative || undefined}
    role={decorative ? undefined : "img"} aria-label={decorative ? undefined : "Round signature, derived from recorded score to par, putts and greens in regulation"}>
    {paths.map((path, i) => (!thumb || i % 2 === 0) && <path d={path} key={i} fill="none" stroke="currentColor"
      strokeWidth={thumb ? 2.6 : i % 3 === 0 ? 1.05 : .62} opacity={thumb ? 1 : i % 3 === 0 ? .96 : .63} />)}
  </svg>;
}
