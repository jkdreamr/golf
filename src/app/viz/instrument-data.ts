import type { PracticeSession } from "../../domain/types";

export function wilson(hits: number, recorded: number): [number, number] | null {
  if (!recorded) return null;
  const p = hits / recorded;
  const z = 1.959963984540054;
  const adjustment = z * z / recorded;
  const center = (p + adjustment / 2) / (1 + adjustment);
  const margin = z * Math.sqrt((p * (1 - p) + adjustment / 4) / recorded) / (1 + adjustment);
  return [Math.max(0, center - margin), Math.min(1, center + margin)];
}

export function percentiles(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  function quantile(p: number) {
    const i = (sorted.length - 1) * p;
    return sorted[Math.floor(i)] + (i % 1) * (sorted[Math.ceil(i)] - sorted[Math.floor(i)]);
  }
  return { p10: quantile(.1), p25: quantile(.25), median: quantile(.5), p75: quantile(.75), p90: quantile(.9) };
}

export function sessionRuns(session: PracticeSession, drillId: string) {
  const attempts = session.attempts.filter((attempt) => attempt.drillId === drillId);
  let streak = 0;
  let best = 0;
  let made = 0;
  let recorded = 0;
  for (const { made: outcome } of attempts) {
    if (typeof outcome === "boolean") recorded++;
    streak = outcome === true ? streak + 1 : 0;
    if (outcome === true) made++;
    best = Math.max(best, streak);
  }
  return { attempts, best, made, recorded };
}

export function runningOutcomes(values: readonly (boolean | null)[]) {
  let made = 0, recorded = 0;
  return values.map((success) => {
    if (typeof success === "boolean") recorded++;
    if (success === true) made++;
    return { made, recorded, rate: recorded ? made / recorded : null };
  });
}

export function localYear(date: string) {
  // Imported calendar dates have no timezone.
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? Number(date.slice(0, 4)) : new Date(date).getFullYear();
}
