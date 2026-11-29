import type { DrillKind, PracticeDrill, PracticeRoutine, PracticeSession } from "../domain/types";
import { comparableResults, rateValue } from "./results";
import { PROTOCOLS, plannedCount, readConfig, writeConfig, type DrillConfig } from "./protocols";

export const PRACTICE_TIMES = [10, 15, 20, 30, 45, 60] as const;
export const FACILITIES = { green: "Putting Green", short: "Short-Game Area", range: "Driving Range", full: "Full Facility" } as const;
export type Facility = keyof typeof FACILITIES;
type Skill = Exclude<DrillKind, "custom">;

const skills: Skill[] = ["putting-ladder", "lag-putting", "approach-random", "up-and-down", "wedge-matrix", "club-gapping"];
const available: Record<Facility, Skill[]> = {
  green: ["putting-ladder", "lag-putting"],
  short: ["up-and-down"],
  range: ["approach-random", "wedge-matrix", "club-gapping"],
  full: skills
};
const seconds: Record<Skill, number> = { "putting-ladder": 20, "lag-putting": 30, "up-and-down": 60, "wedge-matrix": 45, "approach-random": 45, "club-gapping": 55 };

export interface PracticeInput {
  minutes: number;
  facility: Facility;
  now: Date;
  clubs?: readonly string[];
  measureCarry?: boolean;
  goal?: { id: string; title: string; kinds: readonly DrillKind[] };
  needs?: readonly DrillKind[];
  sessions?: readonly PracticeSession[];
}

export function makeDrill(id: string, config: DrillConfig, minutes: number): PracticeDrill {
  const values = writeConfig(config);
  const protocol = PROTOCOLS[config.kind];
  return { id, name: protocol.label, kind: config.kind, ...values, notes: "", settings: { ...values.settings, plannedMinutes: minutes } };
}

function estimate(kind: Skill, count: number) {
  return Math.ceil((60 + seconds[kind] * count) / 60);
}

export function withPracticeEstimate(drill: PracticeDrill): PracticeDrill {
  const config = readConfig(drill);
  const minutes = config.kind === "custom" ? undefined : estimate(config.kind, plannedCount(config));
  return minutes === undefined ? drill : { ...drill, settings: { ...drill.settings, plannedMinutes: minutes } };
}

function practiceConfig(kind: Skill, limit: number, clubs: readonly string[]): DrillConfig {
  const count = Math.max(1, Math.floor((limit * 60 - 60) / seconds[kind]));
  switch (kind) {
    case "putting-ladder": {
      const distances = [3, 6, 9, 12].slice(0, count);
      const reps = Math.min(20, Math.floor(count / distances.length));
      return { kind, distances, reps, goal: reps };
    }
    case "lag-putting": {
      const distances = [20, 30, 40].slice(0, count);
      return { kind, distances, reps: Math.min(20, Math.floor(count / distances.length)), radius: 3 };
    }
    case "up-and-down":
      return { kind, attempts: Math.min(50, count), goal: Math.min(50, count), lies: ["Fringe", "Rough"] };
    case "approach-random":
      return { kind, min: 60, max: 150, step: 15, attempts: Math.min(50, count), criterion: "radius", radius: 30 };
    case "wedge-matrix": {
      const wedges = clubs.filter((club) => club === "PW" || club === "GW" || club === "SW" || club === "LW").slice(0, count);
      if (!wedges.length) throw new Error("Select a wedge to measure wedge carry.");
      const swings = ["Half", "Full"].slice(0, Math.floor(count / wedges.length));
      return { kind, clubs: wedges, swings, reps: Math.min(10, Math.floor(count / (wedges.length * swings.length))) };
    }
    case "club-gapping": {
      const selected = clubs.slice(0, Math.max(1, Math.floor(count / 2)));
      if (!selected.length) throw new Error("Select clubs to measure carry.");
      return { kind, clubs: selected, shots: Math.min(10, Math.floor(count / selected.length)) };
    }
  }
}

export function compilePractice(input: PracticeInput): PracticeRoutine {
  const minutes = Math.floor(input.minutes);
  if (!Number.isFinite(minutes) || minutes < 5 || minutes > 120) throw new Error("Choose between 5 and 120 minutes.");
  const clubs = [...new Set(input.clubs ?? [])];
  const candidates = available[input.facility].filter((kind) => kind === "club-gapping" ? input.measureCarry && clubs.length >= 2
    : kind === "wedge-matrix" ? input.measureCarry && clubs.some((club) => ["PW", "GW", "SW", "LW"].includes(club)) : true);
  const sessions = input.sessions ?? [];
  const order = input.goal?.kinds ?? [];
  const ranked = candidates.map((kind, index) => {
    const last = sessions.filter((s) => s.completedAt !== null && s.routineSnapshotSource === "recorded" && s.routineSnapshot?.drills.some((d) => d.kind === kind && s.attempts.some((a) => a.drillId === d.id)))
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
    const drill = last?.routineSnapshot?.drills.find((d) => d.kind === kind && last.attempts.some((a) => a.drillId === d.id));
    const latest = drill ? comparableResults([last!], drill)[0]?.summary : null;
    const result = latest?.complete ? rateValue(latest.rate) : null;
    const age = last ? Math.min(30, Math.max(0, (input.now.getTime() - Date.parse(last.startedAt)) / 86400000 || 0)) : 30;
    const focus = order.indexOf(kind);
    const score = (focus < 0 ? 0 : 300 - 40 * focus) + (input.needs?.includes(kind) ? 30 : 0) + age / 3 + (result === null ? 0 : (1 - result) * 12);
    return { kind, index, score };
  }).sort((a, b) => b.score - a.score || a.index - b.index);
  const requested = ranked.filter(({ kind }) => order.includes(kind));
  const selected = (requested.length ? requested : ranked).slice(0, minutes < 20 ? 1 : minutes < 40 ? 2 : 3);
  const date = input.now.toISOString();
  const drills = selected.map(({ kind }, index) => {
    const limit = Math.floor(minutes * (index + 1) / selected.length) - Math.floor(minutes * index / selected.length);
    const config = practiceConfig(kind, limit - (limit >= 10 ? 2 : 0), clubs);
    const drill = makeDrill(`compiled-${kind}`, config, estimate(kind, plannedCount(config)));
    drill.settings.compiled = true;
    return drill;
  });
  return {
    id: input.goal && requested.length ? `focus-${input.goal.id}-${date.slice(0, 10)}` : `compiled-${input.facility}-${minutes}`,
    name: input.goal && requested.length ? `${input.goal.title} practice` : drills.length === 1 ? drills[0].name : "Practice Session",
    category: input.goal && requested.length ? "Focus" : "Practice", description: "", drills,
    isSystem: false, createdAt: date, updatedAt: date
  };
}

export const benchmarkKinds = skills;
const puttingConditions = ["Outdoor · Putting Green", "Indoor · Putting Surface"];
const rangeConditions = ["Outdoor · Turf", "Outdoor · Mat", "Indoor · Mat"];
export const benchmarkConditions: Record<Skill, readonly string[]> = {
  "putting-ladder": puttingConditions, "lag-putting": puttingConditions,
  "up-and-down": ["Outdoor · Turf"],
  "wedge-matrix": rangeConditions, "approach-random": rangeConditions, "club-gapping": rangeConditions
};

export function buildBenchmark(kind: Skill, condition: string, now: Date, clubs: readonly string[], setup = ""): PracticeRoutine | null {
  const selected = [...new Set(clubs)];
  const wedges = selected.filter((club) => ["PW", "GW", "SW", "LW"].includes(club));
  const definitions: Record<Skill, DrillConfig> = {
    "putting-ladder": { kind: "putting-ladder", distances: [3, 6, 9, 12], reps: 5, goal: 5 },
    "lag-putting": { kind: "lag-putting", distances: [20, 30, 40], reps: 5, radius: 3 },
    "up-and-down": { kind: "up-and-down", attempts: 12, goal: 12, lies: ["Fringe", "Rough"] },
    "wedge-matrix": { kind: "wedge-matrix", clubs: wedges, swings: ["Half", "Full"], reps: 3 },
    "approach-random": { kind: "approach-random", min: 80, max: 160, step: 20, attempts: 10, criterion: "radius", radius: 30, sequence: [80, 120, 160, 100, 140] },
    "club-gapping": { kind: "club-gapping", clubs: selected, shots: 5 }
  };
  if (!benchmarkConditions[kind].includes(condition) || !setup.trim()
    || (kind === "wedge-matrix" && !wedges.length) || (kind === "club-gapping" && selected.length < 2)) return null;
  const date = now.toISOString();
  const config = definitions[kind];
  const drill = makeDrill(`benchmark-${kind}`, config, estimate(kind, plannedCount(config)));
  drill.settings.benchmark = "1";
  drill.settings.conditions = `${condition} · ${setup.trim()}`;
  return { id: drill.id, name: `${drill.name} Benchmark`, category: "Benchmark", description: String(drill.settings.conditions), drills: [drill], isSystem: false, createdAt: date, updatedAt: date };
}
