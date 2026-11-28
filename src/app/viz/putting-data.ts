import type { Round } from "../../domain/types";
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
  return groups.flatMap(({ min, max, eligible, recorded, hits }, i) => {
    if (!eligible) return [];
    const open = max === Infinity;
    return [{
      key: String(i),
      label: open ? `Over ${min} ft` : min ? `Over ${min} to ${max} ft` : `Up to ${max} ft`,
      shortLabel: open ? `>${min} ft` : min ? `${min}–${max} ft` : `≤${max} ft`,
      feet: open ? observedMean(rounds, min) : (min + max) / 2,
      eligible, recorded, hits, threePutts: recorded ? threePutts[i].recorded : undefined, open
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
