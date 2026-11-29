import type { PracticeSession, Round } from "../../domain/types";
import { firstPuttResults, playedHoles } from "../../stats/explorer";

export type PuttingBucket = {
  key: string;
  label: string;
  shortLabel: string;
  feet: number | null;
  hits: number;
  recorded: number;
  eligible: number;
  threePutts?: number;
  open?: boolean;
  rounds?: ReadonlySet<Round>;
  sessions?: ReadonlySet<PracticeSession>;
};

function observedMean(rounds: Round[], over: number) {
  const fields = new Map(rounds.map((round) => [round.id, round.templateFields.filter(({ kind, label, unit }) =>
    kind === "number" && /^first[- ]putt (distance|length)$/i.test(label.trim()) && /^(ft|feet)$/i.test(unit.trim()))]));
  let count = 0;
  let mean = 0;
  for (const { hole, round } of playedHoles(rounds)) {
    const ids = fields.get(round.id)!;
    const feet = ids.length === 1 ? hole.customValues[ids[0].id] : null;
    if (typeof feet !== "number" || !Number.isFinite(feet) || feet <= over ||
      typeof hole.putts !== "number" || !Number.isFinite(hole.putts) || hole.putts < 1) continue;
    mean += (feet - mean) / ++count;
  }
  return count ? mean : null;
}

export function coursePuttingBuckets(rounds: Round[]): PuttingBucket[] {
  const groups = firstPuttResults(rounds);
  const threePutts = firstPuttResults(rounds.map((round) => ({
    ...round, holes: round.holes.filter(({ putts }) => putts !== null && putts >= 3)
  })));
  return groups.flatMap(({ min, max, eligible, recorded, hits, rounds: sources }, i) => {
    if (!eligible) return [];
    const open = max === Infinity;
    return [{
      key: String(i),
      label: open ? `Over ${min} ft` : min ? `Over ${min} to ${max} ft` : `Up to ${max} ft`,
      shortLabel: open ? `>${min} ft` : min ? `${min}–${max} ft` : `≤${max} ft`,
      feet: open ? observedMean(rounds, min) : (min + max) / 2,
      eligible, recorded, hits, rounds: sources, threePutts: recorded ? threePutts[i].recorded : undefined, open
    }];
  });
}

export function nearestDistance(rows: readonly PuttingBucket[], distance: number, current: number) {
  let closest = current;
  let delta = Infinity;
  rows.forEach(({ feet }, i) => {
    if (feet === null) return;
    const candidate = Math.abs(feet - distance);
    if (candidate < delta) { delta = candidate; closest = i; }
  });
  return closest;
}

export function puttingCurve(points: readonly (readonly [number, number])[]) {
  const widths = points.slice(1).map(([x], i) => x - points[i][0]);
  const slopes = widths.map((width, i) => (points[i + 1][1] - points[i][1]) / width);
  const tangents = points.map((_, i) => {
    const before = slopes[i - 1], after = slopes[i];
    if (before === undefined || after === undefined) return before ?? after ?? 0;
    return before * after > 0 ? (before + after) / 2 : 0;
  });
  slopes.forEach((slope, i) => {
    if (slope === 0) { tangents[i] = tangents[i + 1] = 0; return; }
    const magnitude = Math.hypot(tangents[i] / slope, tangents[i + 1] / slope);
    if (magnitude > 3) {
      tangents[i] *= 3 / magnitude;
      tangents[i + 1] *= 3 / magnitude;
    }
  });
  return points.length ? `M${points[0].join(",")}` + widths.map((width, i) => {
    const [x, y] = points[i], [endX, endY] = points[i + 1];
    return `C${x + width / 3},${y + tangents[i] * width / 3} ${endX - width / 3},${endY - tangents[i + 1] * width / 3} ${endX},${endY}`;
  }).join("") : "";
}
