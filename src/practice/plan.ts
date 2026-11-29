import type { PracticeAttempt, PracticeCursor, PracticeDrill, PracticeRoutine, PracticeSession } from "../domain/types";
import { plannedCount, readConfig, type DrillConfig } from "./protocols";

export interface DrillSet {
  key: string;
  drillId: string;
  label: string;
  reps: number;
  distance?: number;
  club?: string;
  swing?: string;
}

export interface SetProgress extends DrillSet { attempts: PracticeAttempt[]; done: boolean }

export interface DrillProgress {
  drill: PracticeDrill;
  config: DrillConfig;
  sets: SetProgress[];
  attempts: PracticeAttempt[];
  planned: number;
  done: boolean;
  skipped: boolean;
}

export function buildSets(drill: PracticeDrill, config = readConfig(drill)): DrillSet[] {
  const base = { drillId: drill.id };
  switch (config.kind) {
    case "putting-ladder":
    case "lag-putting":
      return config.distances.map((distance, i) => ({ ...base, key: `d${i}:${distance}`, label: `${distance} ft`, reps: config.reps, distance }));
    case "wedge-matrix":
      return config.clubs.flatMap((club) => config.swings.map((swing) => ({ ...base, key: `${club}|${swing}`, label: `${club} · ${swing}`, reps: config.reps, club, swing })));
    case "club-gapping":
      return config.clubs.map((club) => ({ ...base, key: club, label: club, reps: config.shots, club }));
    default:
      return [{ ...base, key: "all", label: "Attempts", reps: plannedCount(config) }];
  }
}

/** Assign attempts to sets: by their recorded set key when present, otherwise in order (legacy attempts). */
export function drillProgress(drill: PracticeDrill, attempts: readonly PracticeAttempt[], skipped = false): DrillProgress {
  const config = readConfig(drill);
  const sets = buildSets(drill, config).map((set) => ({ ...set, attempts: [] as PracticeAttempt[], done: false }));
  const own = attempts.filter((attempt) => attempt.drillId === drill.id);
  const unkeyed: PracticeAttempt[] = [];
  for (const attempt of own) {
    const set = sets.find((item) => item.key === attempt.measurements?.set);
    if (set) set.attempts.push(attempt); else unkeyed.push(attempt);
  }
  for (const attempt of unkeyed) (sets.find((set) => set.attempts.length < set.reps) ?? sets.at(-1))?.attempts.push(attempt);
  for (const set of sets) set.done = set.attempts.length >= set.reps;
  const planned = plannedCount(config);
  return { drill, config, sets, attempts: own, planned, done: sets.every((set) => set.done), skipped };
}

export interface SessionPlan {
  drills: DrillProgress[];
  current: DrillProgress | null;
  complete: boolean;
  recorded: number;
  planned: number;
}

export function sessionPlan(routine: PracticeRoutine, session: Pick<PracticeSession, "attempts" | "cursor">): SessionPlan {
  const skipped = new Set(session.cursor?.skipped ?? []);
  const drills = routine.drills.map((drill) => drillProgress(drill, session.attempts, skipped.has(drill.id)));
  const open = (item: DrillProgress) => !item.done && !item.skipped;
  const chosen = drills.find((item) => item.drill.id === session.cursor?.drillId);
  const current = chosen && open(chosen) ? chosen : drills.find(open) ?? chosen ?? null;
  return {
    drills,
    current: drills.some(open) ? current : null,
    complete: drills.length > 0 && !drills.some(open),
    recorded: drills.reduce((total, item) => total + item.attempts.length, 0),
    planned: drills.reduce((total, item) => total + item.planned, 0)
  };
}

export function currentSet(progress: DrillProgress, preferredKey?: string | null): SetProgress {
  const preferred = progress.sets.find((set) => set.key === preferredKey && !set.done);
  return preferred ?? progress.sets.find((set) => !set.done) ?? progress.sets.at(-1)!;
}

export function nextCursor(plan: SessionPlan, fromDrillId: string, cursor: PracticeCursor | null | undefined): PracticeCursor {
  const skipped = cursor?.skipped ?? [];
  const index = plan.drills.findIndex((item) => item.drill.id === fromDrillId);
  const ordered = [...plan.drills.slice(index + 1), ...plan.drills.slice(0, index + 1)];
  const next = ordered.find((item) => !item.done && !item.skipped && item.drill.id !== fromDrillId);
  return { drillId: next?.drill.id ?? fromDrillId, skipped };
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Deterministic target for shot n so a resumed or undone session shows the same target. */
export function approachTarget(sessionId: string, drillId: string, shot: number, config: { min: number; max: number; step: number; sequence?: readonly number[] }): number {
  if (config.sequence?.length) return config.sequence[shot % config.sequence.length];
  const steps = Math.floor((config.max - config.min) / config.step) + 1;
  let previous: number | null = null;
  let value = config.min;
  for (let n = 0; n <= shot; n++) {
    let index = hash(`${sessionId}:${drillId}:${n}`) % steps;
    if (steps > 1 && config.min + index * config.step === previous) index = (index + 1) % steps;
    value = config.min + index * config.step;
    previous = value;
  }
  return value;
}

export function upAndDownLie(lies: readonly string[], attempt: number): string {
  return lies.length ? lies[attempt % lies.length] : "";
}
