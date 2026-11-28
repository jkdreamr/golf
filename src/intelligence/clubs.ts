import type { PracticeSession } from "../domain/types";
import { practiceFacts, type CarryFact } from "./facts";
import { measure, outcome, type EvidenceSample } from "./types";

export interface CarryDistribution extends EvidenceSample {
  kind: CarryFact["drillKind"];
  club: string | null;
  targetYards: number | null;
  swing: string | null;
  unit: "yd";
  mean: number | null;
  median: number | null;
  sd: number | null;
  p10: number | null;
  p90: number | null;
  range: { min: number; max: number } | null;
  latestDate: string | null;
}

function quantile(sorted: number[], percentile: number): number {
  const index = (sorted.length - 1) * percentile;
  const lower = Math.floor(index);
  return sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower);
}

export function carryDistributions(sessions: readonly PracticeSession[]): CarryDistribution[] {
  const groups = new Map<string, CarryFact[]>();
  for (const fact of practiceFacts(sessions).carries) {
    if (fact.snapshotSource === "legacy-inferred") continue;
    if (fact.drillKind === "club-gapping" ? !fact.club : fact.targetYards === null || !fact.swing) continue;
    const key = JSON.stringify([fact.drillKind, fact.club?.toLowerCase(), fact.targetYards, fact.swing?.toLowerCase()]);
    const group = groups.get(key) ?? [];
    if (!groups.has(key)) groups.set(key, group);
    group.push(fact);
  }
  return [...groups].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([, group]) => {
    const [{ drillKind, club, targetYards, swing }] = group;
    const comparability = drillKind === "club-gapping" ? `${club} measured carry` : `${targetYards} yd wedge target · ${swing}${club ? ` · ${club}` : ""}`;
    const { value: mean, ...sample } = measure(group.map((fact) => outcome(fact.carryYards, fact.evidence, "practice")), "yd", comparability);
    const recorded = group.filter((fact) => fact.carryYards !== null);
    const sorted = recorded.map((fact) => fact.carryYards!).sort((a, b) => a - b);
    const { n } = sample;
    return {
      ...sample, kind: drillKind, club, targetYards, swing, unit: "yd", mean,
      median: n ? quantile(sorted, 0.5) : null,
      sd: n >= 3 && mean !== null ? Math.sqrt(sorted.reduce((sum, carry) => sum + (carry - mean) ** 2, 0) / (n - 1)) : null,
      p10: n >= 5 ? quantile(sorted, 0.1) : null,
      p90: n >= 5 ? quantile(sorted, 0.9) : null,
      range: n >= 5 ? { min: sorted[0], max: sorted[n - 1] } : null,
      latestDate: recorded.at(-1)?.evidence.date ?? null
    };
  });
}
