import type { PracticeAttempt, PracticeDrill, PracticeSession } from "../domain/types";
import { drillProgress, type DrillProgress } from "./plan";
import { comparableKey, plannedCount, readConfig } from "./protocols";

export interface Rate { hits: number; recorded: number }
export interface CellSummary { key: string; label: string; n: number; mean: number | null; low: number | null; high: number | null; total: number | null }
export interface DrillSummary {
  drillId: string;
  kind: PracticeDrill["kind"];
  rate: Rate | null;
  rows: Array<{ key: string; label: string; rate: Rate }>;
  cells: CellSummary[];
  misses: Record<string, number>;
  recorded: number;
  planned: number;
  complete: boolean;
}

export const rateValue = (rate: Rate | null) => rate && rate.recorded ? rate.hits / rate.recorded : null;

function tally(attempts: readonly PracticeAttempt[]): Rate {
  const outcomes = attempts.filter((attempt) => attempt.made !== null);
  return { hits: outcomes.filter((attempt) => attempt.made).length, recorded: outcomes.length };
}

const num = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : null;
const median = (values: number[]) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

function cell(key: string, label: string, attempts: readonly PracticeAttempt[], center: "mean" | "median"): CellSummary {
  const carries = attempts.map((attempt) => num(attempt.measurements?.carry) ?? (attempt.unit === "yd" ? num(attempt.value) : null)).filter((n): n is number => n !== null);
  const totals = attempts.map((attempt) => num(attempt.measurements?.total)).filter((n): n is number => n !== null);
  return {
    key, label, n: carries.length,
    mean: carries.length ? (center === "mean" ? carries.reduce((a, b) => a + b, 0) / carries.length : median(carries)) : null,
    low: carries.length ? Math.min(...carries) : null,
    high: carries.length ? Math.max(...carries) : null,
    total: median(totals)
  };
}

export function summarizeDrill(progress: DrillProgress): DrillSummary {
  const { drill, config, sets, attempts } = progress;
  const base = { drillId: drill.id, kind: drill.kind, recorded: attempts.length, planned: plannedCount(config), complete: progress.done, rows: [] as DrillSummary["rows"], cells: [] as CellSummary[], misses: {} as Record<string, number> };
  switch (config.kind) {
    case "wedge-matrix":
      return { ...base, rate: null, cells: sets.map((set) => cell(set.key, set.label, set.attempts, "mean")) };
    case "club-gapping":
      return { ...base, rate: null, cells: sets.map((set) => cell(set.key, set.label, set.attempts, "median")) };
    default: {
      const misses: Record<string, number> = {};
      for (const attempt of attempts) {
        const direction = attempt.measurements?.direction;
        if (attempt.made === false && typeof direction === "string") misses[direction] = (misses[direction] ?? 0) + 1;
      }
      const rows = config.kind === "putting-ladder" || config.kind === "lag-putting" ? sets.map((set) => ({ key: set.key, label: set.label, rate: tally(set.attempts) }))
        : config.kind === "up-and-down" ? [...new Set(attempts.map((attempt) => String(attempt.measurements?.lie ?? "")).filter(Boolean))].map((lie) => ({ key: lie, label: lie, rate: tally(attempts.filter((attempt) => attempt.measurements?.lie === lie)) }))
        : [];
      return { ...base, rate: tally(attempts), rows, misses };
    }
  }
}

/** Gaps between consecutive clubs by median carry, in bag order. */
export function clubGaps(cells: readonly CellSummary[]): Array<{ from: string; to: string; gap: number }> {
  const known = cells.filter((item) => item.mean !== null);
  return known.slice(1).map((item, i) => ({ from: known[i].label, to: item.label, gap: known[i].mean! - item.mean! }));
}

export interface ComparableResult { session: PracticeSession; drill: PracticeDrill; summary: DrillSummary }

/** Earlier finished sessions that recorded this exact protocol. Legacy-inferred snapshots are never compared. */
export function comparableResults(sessions: readonly PracticeSession[], drill: PracticeDrill, excludeSessionId?: string): ComparableResult[] {
  const key = comparableKey(drill);
  return sessions
    .filter((session) => session.id !== excludeSessionId && session.completedAt !== null && session.routineSnapshotSource === "recorded" && session.routineSnapshot)
    .flatMap((session) => {
      const match = session.routineSnapshot!.drills.find((item) => item.kind === drill.kind && comparableKey(item) === key);
      if (!match) return [];
      const summary = summarizeDrill(drillProgress(match, session.attempts));
      return summary.recorded ? [{ session, drill: match, summary }] : [];
    })
    .sort((a, b) => b.session.startedAt.localeCompare(a.session.startedAt));
}

/** Best make/hit rate among sessions that finished the full protocol. */
export function bestRate(results: readonly ComparableResult[]): ComparableResult | null {
  let best: ComparableResult | null = null;
  for (const result of results) {
    const value = rateValue(result.summary.rate);
    if (value === null || !result.summary.complete) continue;
    if (!best || value > rateValue(best.summary.rate)!) best = result;
  }
  return best;
}

export function isNewBest(current: DrillSummary, previous: readonly ComparableResult[]): boolean {
  const value = rateValue(current.rate);
  if (value === null || !current.complete) return false;
  const best = bestRate(previous);
  return best !== null && value > rateValue(best.summary.rate)!;
}

export interface PersonalBest { key: string; label: string; detail: string; result: ComparableResult }

export function personalBests(sessions: readonly PracticeSession[], label: (drill: PracticeDrill) => string, detail: (drill: PracticeDrill) => string): PersonalBest[] {
  const groups = new Map<string, ComparableResult[]>();
  for (const session of sessions) {
    if (session.completedAt === null || session.routineSnapshotSource !== "recorded" || !session.routineSnapshot) continue;
    for (const drill of session.routineSnapshot.drills) {
      const summary = summarizeDrill(drillProgress(drill, session.attempts));
      if (!summary.rate || !summary.complete) continue;
      const key = comparableKey(drill);
      groups.set(key, [...groups.get(key) ?? [], { session, drill, summary }]);
    }
  }
  return [...groups.entries()].flatMap(([key, results]) => {
    const best = bestRate(results);
    return best ? [{ key, label: label(best.drill), detail: detail(best.drill), result: best }] : [];
  }).sort((a, b) => b.result.session.startedAt.localeCompare(a.result.session.startedAt));
}

export function sessionHeadline(session: PracticeSession): string {
  const drills = session.routineSnapshot?.drills ?? [];
  if (!drills.length) return `${session.attempts.length} ${session.attempts.length === 1 ? "attempt" : "attempts"}`;
  const all = tally(session.attempts);
  const measured = session.attempts.filter((attempt) => attempt.made === null).length;
  return [all.recorded ? `${all.hits} of ${all.recorded}` : "", measured ? `${measured} ${measured === 1 ? "shot" : "shots"} measured` : ""].filter(Boolean).join(" · ") || "No attempts";
}

export { readConfig };
