import type { HoleMap } from "../data/course-catalog";
import type { CourseTee, PracticeSession, Round } from "../domain/types";
import { carryDistributions } from "./clubs";
import type { GoalId } from "./goals";
import type { EvidenceSample, Measure } from "./types";

export type RehearsalFocus = "greens" | "fairways" | "wedge-distance" | "scrambling";
export type RehearsalLengthSource = "Verified Scorecard" | "Saved Tee" | "Recorded Scorecard" | "Mapped Estimate";
export type RehearsalTee = Pick<CourseTee, "id" | "name" | "pars" | "yardages"> & { source: RehearsalLengthSource };
export type RehearsalScorecard = { tees: readonly Omit<RehearsalTee, "source">[] };
export interface RehearsalTarget {
  hole: number | null;
  par: number | null;
  yards: number | null;
  length: number | null;
  source: RehearsalLengthSource | null;
  type: "Tee Shot" | "Approach" | "Generic";
  assumedTeeClub: string | null;
  recordedCarry: number | null;
  carrySamples: number;
  misses: number;
  opportunities: number;
  recordId: string | null;
}

export function rehearsalFocus(goal?: GoalId): RehearsalFocus {
  if (goal === "fairways" || goal === "wedge-distance" || goal === "scrambling") return goal;
  return "greens";
}

export function recordedTees(history: readonly Round[]): RehearsalTee[] {
  const byTee = new Map<string, RehearsalTee>();
  for (const round of [...history].sort((a, b) => b.startedAt.localeCompare(a.startedAt))) {
    if (round.status !== "complete" || !round.teeName.trim() || !round.holes.some(({ yardage }) => validYards(yardage))) continue;
    const id = round.teeId ?? round.teeName.trim().toLowerCase();
    const tee = byTee.get(id) ?? { id, name: round.teeName, source: "Recorded Scorecard", pars: [], yardages: [] };
    for (const hole of round.holes) {
      const i = hole.number - 1;
      tee.yardages[i] ??= validYards(hole.yardage) ? hole.yardage : null;
      tee.pars[i] ??= hole.par;
    }
    byTee.set(id, tee);
  }
  return [...byTee.values()];
}

export function catalogTees(scorecard: RehearsalScorecard | undefined, history: readonly Round[]): RehearsalTee[] {
  const verified = scorecard?.tees ?? [];
  const tees: RehearsalTee[] = verified.map((tee) => ({ ...tee, source: "Verified Scorecard" }));
  return [...tees, ...recordedTees(history).filter(({ id }) => !verified.some((tee) => tee.id === id))];
}

const validYards = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

export function measuredClubs(sessions: readonly PracticeSession[]) {
  const setups = new Map<string, PracticeSession[]>();
  for (const session of [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    if (session.routineSnapshotSource !== "recorded" || !session.routineSnapshot) continue;
    for (const drill of session.routineSnapshot.drills) {
      if (drill.kind !== "club-gapping") continue;
      const { conditions, benchmark } = drill.settings;
      // Without recorded conditions, only shots from the same drill are known to share a setup.
      const key = conditions ? JSON.stringify([benchmark, conditions]) : JSON.stringify([session.id, drill.id]);
      const cohort = setups.get(key) ?? [];
      cohort.push({ ...session, routineSnapshot: { ...session.routineSnapshot, drills: [drill] },
        attempts: session.attempts.filter((a) => a.drillId === drill.id) });
      setups.set(key, cohort);
    }
  }
  const clubs = [...setups.values()].flatMap(carryDistributions)
    .filter((d) => d.club && validYards(d.median) && d.n > 0)
    .sort((a, b) => (b.latestDate ?? "").localeCompare(a.latestDate ?? ""));
  return clubs.filter(({ club }, i) => clubs.findIndex((d) => d.club?.toLowerCase() === club?.toLowerCase()) === i);
}

export function courseTargets({ maps, tee, history, sessions, teeClub, focus, limit = 3 }: {
  maps: readonly HoleMap[]; tee?: RehearsalTee; history: readonly Round[]; sessions: readonly PracticeSession[];
  teeClub: string; focus: RehearsalFocus; limit?: number;
}): RehearsalTarget[] {
  const carries = measuredClubs(sessions);
  const carry = carries.find((item) => item.club === teeClub);
  const wedge = carries.filter((item) => ["PW", "GW", "SW", "LW"].includes(item.club!));
  const wedgeRange = wedge.length ? Math.max(...wedge.map((item) => item.median!)) : null;
  const courseRounds = [...history].filter(({ status, teeName, teeId }) => status === "complete" &&
    (!tee || (teeId ? teeId === tee.id : teeName.trim().toLowerCase() === tee.name.trim().toLowerCase())))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const holes = [...new Set([...maps.map(({ number }) => number), ...(tee?.yardages.map((_, i) => i + 1) ?? []).filter(Boolean)])].sort((a, b) => a - b);
  const targets = holes.flatMap((number): RehearsalTarget[] => {
    const map = maps.find((item) => item.number === number);
    const teeLength = tee?.yardages[number - 1];
    const length = validYards(teeLength) ? teeLength : map?.length;
    const source = validYards(teeLength) ? tee!.source : "Mapped Estimate";
    const par = tee?.pars[number - 1] ?? map?.par ?? null;
    if (!validYards(length) || (par !== 3 && par !== 4 && par !== 5)) return [];
    const teeShot = focus === "fairways" && par > 3;
    const median = carry?.median ?? null;
    const yards = teeShot ? median : par === 3 ? length : median === null ? null : length - median;
    if (!validYards(yards) || yards > 300 || (focus === "wedge-distance" && wedgeRange !== null && yards > wedgeRange)) return [];
    const observations = courseRounds.flatMap((round) => {
      const hole = round.holes.find((h) => h.number === number && h.played);
      if (!hole) return [];
      const observed = teeShot ? hole.fairway === null ? null : hole.fairway === "hit"
        : focus === "scrambling" ? hole.greenInRegulation === false && hole.score !== null && hole.par !== null ? hole.score <= hole.par : null
          : hole.greenInRegulation;
      return observed === null ? [] : [{ observed, id: round.id }];
    });
    return [{ hole: number, par, yards: Math.round(yards), length: Math.round(length), source,
      type: teeShot ? "Tee Shot" : "Approach", assumedTeeClub: par > 3 ? teeClub : null,
      recordedCarry: par > 3 ? median : null, carrySamples: par > 3 ? carry?.n ?? 0 : 0,
      misses: observations.filter(({ observed }) => !observed).length, opportunities: observations.length, recordId: observations[0]?.id ?? null }];
  }).sort((a, b) => b.misses - a.misses || b.opportunities - a.opportunities || (a.hole ?? 0) - (b.hole ?? 0)).slice(0, limit);
  if (targets.length) return targets;
  return [{ hole: null, par: null, yards: null, length: null, source: null, type: "Generic",
    assumedTeeClub: null, recordedCarry: null, carrySamples: 0, misses: 0, opportunities: 0, recordId: null }];
}

export interface ThreePuttScenario extends EvidenceSample {
  strokesPer18: number | null;
  arithmetic: string[];
  assumptions: string[];
}

export function threePuttScenario(current: Measure, targetPer18: number): ThreePuttScenario {
  const { value, unit, ...sample } = current;
  const assumptions = [
    "Each three-putt avoided saves exactly one stroke.",
    "Other scoring stays the same. This is hypothetical, not a forecast or strokes gained."
  ];
  const per18 = unit === "proportion" && value !== null ? value * 18 : value;
  const unavailable = (reason: string) => ({ ...sample, strokesPer18: null, arithmetic: [reason], assumptions });
  if (!Number.isFinite(targetPer18) || targetPer18 < 0 || targetPer18 > 18) return unavailable("Enter a target between 0 and 18 three-putts per 18 holes.");
  if (unit !== "proportion" && unit !== "three-putts per 18 holes") return unavailable("Use a recorded three-putt measure.");
  if (!current.n || per18 === null || !Number.isFinite(per18) || per18 < 0 || per18 > 18) return unavailable("No usable on-course three-putt rate to compare.");
  const avoided = Math.max(0, per18 - targetPer18);
  const format = (number: number) => String(Number(number.toFixed(2)));
  const arithmetic = [
    ...(unit === "proportion" ? [`${format(per18 / 18 * 100)}% of recorded holes × 18 = ${format(per18)} three-putts per 18 holes`] : []),
    avoided > 0
      ? `${format(per18)} current − ${format(targetPer18)} target = ${format(avoided)} fewer three-putts per 18 holes`
      : "The target is not lower than the current rate; no savings assumed.",
    `${format(avoided)} fewer three-putts × 1 stroke = ${format(avoided)} strokes saved per 18 holes`
  ];
  return { ...sample, strokesPer18: avoided, arithmetic, assumptions };
}
