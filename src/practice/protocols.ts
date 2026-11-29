import type { DrillKind, OptionalValue, PracticeDrill } from "../domain/types";

export type ApproachCriterion = "green" | "radius";

export type DrillConfig =
  | { kind: "putting-ladder"; distances: number[]; reps: number; goal: number }
  | { kind: "lag-putting"; distances: number[]; reps: number; radius: number }
  | { kind: "up-and-down"; attempts: number; goal: number; lies: string[] }
  | { kind: "wedge-matrix"; clubs: string[]; swings: string[]; reps: number }
  | { kind: "approach-random"; min: number; max: number; step: number; attempts: number; criterion: ApproachCriterion; radius: number; sequence?: readonly number[] }
  | { kind: "club-gapping"; clubs: string[]; shots: number }
  | { kind: "custom"; attempts: number };

export interface Protocol {
  kind: DrillKind;
  label: string;
  measures: string;
  success: (config: DrillConfig) => string;
}

export const BAG = ["Driver", "3W", "5W", "7W", "Hybrid", "3i", "4i", "5i", "6i", "7i", "8i", "9i", "PW", "GW", "SW", "LW"] as const;
export const WEDGES = ["PW", "GW", "SW", "LW"] as const;
export const SWINGS = ["Half", "Three-quarter", "Full"] as const;
export const LIES = ["Fringe", "Rough", "Bunker"] as const;

export const PROTOCOLS: Record<DrillKind, Protocol> = {
  "putting-ladder": {
    kind: "putting-ladder", label: "Putting ladder",
    measures: "Make rate at each distance",
    success: (c) => c.kind === "putting-ladder" ? `${c.goal} of ${c.reps} holed at each distance` : ""
  },
  "lag-putting": {
    kind: "lag-putting", label: "Lag putting",
    measures: "Share of long putts left inside the circle, and whether misses finish short or long",
    success: (c) => c.kind === "lag-putting" ? `Holed or inside ${c.radius} ft` : ""
  },
  "up-and-down": {
    kind: "up-and-down", label: "Up and down",
    measures: "Saves from around the green in two strokes or fewer",
    success: (c) => c.kind === "up-and-down" ? `Holed in 2 or fewer · goal ${c.goal} of ${c.attempts}` : ""
  },
  "wedge-matrix": {
    kind: "wedge-matrix", label: "Wedge calibration",
    measures: "Average carry and spread for each club and swing length",
    success: () => "Record the carry of every shot"
  },
  "approach-random": {
    kind: "approach-random", label: "Approach challenge",
    measures: "Hit rate to changing targets and where misses finish",
    success: (c) => c.kind === "approach-random" ? (c.criterion === "green" ? "Ball finishes on the green" : `Ball finishes inside ${c.radius} ft`) : ""
  },
  "club-gapping": {
    kind: "club-gapping", label: "Club gapping",
    measures: "Typical carry and total for each club, and the gap between clubs",
    success: () => "Record carry; total if you can see it"
  },
  custom: {
    kind: "custom", label: "Custom drill",
    measures: "Completed reps out of attempts",
    success: (c) => c.kind === "custom" ? `${c.attempts} attempts` : ""
  }
};

const toNumbers = (value: OptionalValue | undefined, fallback: number[]) => {
  if (typeof value === "number") return [value];
  if (typeof value !== "string") return fallback;
  const parsed = value.split(",").map((part) => Number(part.trim())).filter((n) => Number.isFinite(n) && n > 0);
  return parsed.length ? parsed : fallback;
};
const toList = (value: OptionalValue | undefined, fallback: readonly string[]) => {
  if (typeof value !== "string") return [...fallback];
  const parsed = value.split(",").map((part) => part.trim()).filter(Boolean);
  return parsed.length ? parsed : [...fallback];
};
const toCount = (value: OptionalValue | undefined, fallback: number, max = 100) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback;
};
const swingLabel = (swing: string) => ({ half: "Half", "three-quarter": "Three-quarter", full: "Full" })[swing.toLowerCase()] ?? swing;

export function readConfig(drill: PracticeDrill): DrillConfig {
  const s = drill.settings ?? {};
  switch (drill.kind) {
    case "putting-ladder": {
      const reps = toCount(s.reps, 5, 20);
      return { kind: drill.kind, distances: toNumbers(s.distances, [3, 6, 9, 12]), reps, goal: Math.min(reps, toCount(drill.target, Math.min(3, reps))) };
    }
    case "lag-putting":
      return { kind: drill.kind, distances: toNumbers(s.distances, [20, 30, 40]), reps: toCount(s.reps, 5, 20), radius: toCount(drill.target ?? s.radius, 3, 20) };
    case "up-and-down": {
      const attempts = toCount(s.attempts, 10, 50);
      return { kind: drill.kind, attempts, goal: Math.min(attempts, toCount(drill.target, Math.ceil(attempts * 0.7))), lies: toList(s.lies, LIES) };
    }
    case "wedge-matrix":
      return { kind: drill.kind, clubs: toList(s.clubs, WEDGES), swings: toList(s.swings, SWINGS).map(swingLabel), reps: toCount(s.reps, 3, 10) };
    case "approach-random": {
      const min = toCount(s.min, 80, 300), max = Math.max(min, toCount(s.max, 200, 300));
      const sequence = toNumbers(s.sequence, []).filter((yards) => yards >= min && yards <= max);
      return { kind: drill.kind, min, max, step: toCount(s.step, 10, 50), attempts: toCount(s.attempts, 10, 50), criterion: s.criterion === "radius" ? "radius" : "green", radius: toCount(s.radius, 20, 100), ...(sequence.length ? { sequence } : {}) };
    }
    case "club-gapping":
      return { kind: drill.kind, clubs: toList(s.clubs, BAG), shots: toCount(s.shots, 3, 10) };
    default:
      return { kind: "custom", attempts: toCount(s.attempts ?? s.reps, 10, 100) };
  }
}

export function writeConfig(config: DrillConfig): Pick<PracticeDrill, "target" | "unit" | "settings"> {
  switch (config.kind) {
    case "putting-ladder": return { target: config.goal, unit: "ft", settings: { distances: config.distances.join(","), reps: config.reps } };
    case "lag-putting": return { target: config.radius, unit: "ft", settings: { distances: config.distances.join(","), reps: config.reps } };
    case "up-and-down": return { target: config.goal, unit: "saves", settings: { attempts: config.attempts, lies: config.lies.join(",") } };
    case "wedge-matrix": return { target: null, unit: "yd", settings: { clubs: config.clubs.join(","), swings: config.swings.join(","), reps: config.reps } };
    case "approach-random": return { target: null, unit: "yd", settings: { min: config.min, max: config.max, step: config.step, attempts: config.attempts, criterion: config.criterion, radius: config.radius, ...(config.sequence?.length ? { sequence: config.sequence.join(",") } : {}) } };
    case "club-gapping": return { target: null, unit: "yd", settings: { clubs: config.clubs.join(","), shots: config.shots } };
    default: return { target: null, unit: "", settings: { attempts: config.attempts } };
  }
}

export function defaultDrill(kind: DrillKind): PracticeDrill {
  const config = readConfig({ id: "", name: "", kind, target: null, unit: "", notes: "", settings: {} });
  return { id: crypto.randomUUID(), name: PROTOCOLS[kind].label, kind, notes: "", ...writeConfig(config) };
}

export function drillTitle(drill: PracticeDrill): string {
  if (drill.settings?.rehearsal && !drill.settings.rehearsalGeneric) return drill.name;
  return drill.kind === "custom" ? drill.name || PROTOCOLS.custom.label : PROTOCOLS[drill.kind]?.label ?? drill.name;
}

export function describeConfig(config: DrillConfig): string {
  switch (config.kind) {
    case "putting-ladder": return `${config.distances.join(", ")} ft · ${config.reps} each`;
    case "lag-putting": return `${config.distances.join(", ")} ft · ${config.reps} each`;
    case "up-and-down": return `${config.attempts} attempts · ${config.lies.join(", ")}`;
    case "wedge-matrix": return `${config.clubs.join(", ")} · ${config.swings.length} swings · ${config.reps} each`;
    case "approach-random": return `${config.attempts} shots · ${config.min}–${config.max} yd`;
    case "club-gapping": return `${config.clubs.length} clubs · ${config.shots} each`;
    default: return `${config.attempts} attempts`;
  }
}

export function plannedCount(config: DrillConfig): number {
  switch (config.kind) {
    case "putting-ladder": case "lag-putting": return config.distances.length * config.reps;
    case "wedge-matrix": return config.clubs.length * config.swings.length * config.reps;
    case "club-gapping": return config.clubs.length * config.shots;
    default: return config.attempts;
  }
}

/** Stable identity of a protocol: same kind, targets, units and scoring means results are comparable. */
export function comparableKey(drill: PracticeDrill): string {
  const config = readConfig(drill);
  if (drill.settings?.benchmark) return JSON.stringify([config, drill.settings.benchmark, drill.settings.conditions]);
  if (drill.settings?.rehearsal) {
    const s = drill.settings;
    return JSON.stringify([config, s.rehearsal, s.rehearsalMapped, s.rehearsalHole, s.rehearsalTeeId ?? s.rehearsalTee, s.rehearsalTarget, drill.name]);
  }
  return JSON.stringify(config);
}

export function shortSwing(swing: string): string {
  return ({ "three-quarter": "¾", quarter: "¼", half: "Half", full: "Full" } as Record<string, string>)[swing.toLowerCase()] ?? swing;
}
