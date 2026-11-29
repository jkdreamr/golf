import { describe, expect, it } from "vitest";
import type { PracticeSession } from "../domain/types";
import { benchmarkConditions, benchmarkKinds, buildBenchmark, compilePractice, FACILITIES, PRACTICE_TIMES, type Facility } from "./compiler";
import { approachTarget, buildSets } from "./plan";
import { comparableKey, plannedCount, PROTOCOLS, readConfig } from "./protocols";

const now = new Date("2026-01-20T00:00:00Z");
const clubs = ["7i", "PW", "SW"];

describe("practice compiler", () => {
  it("is deterministic, fits the chosen budget and defines executable criteria at every facility", () => {
    for (const facility of Object.keys(FACILITIES) as Facility[]) {
      for (const minutes of PRACTICE_TIMES) {
        const input = { minutes, facility, now, clubs, measureCarry: true };
        const routine = compilePractice(input);
        expect(routine).toEqual(compilePractice(input));
        expect(routine.drills.reduce((sum, d) => sum + Number(d.settings.plannedMinutes), 0)).toBeLessThanOrEqual(minutes);
        for (const drill of routine.drills) {
          expect(plannedCount(readConfig(drill))).toBeGreaterThan(0);
          expect(PROTOCOLS[drill.kind].success(readConfig(drill))).not.toBe("");
        }
      }
    }
  });

  it("fits focus and observed needs to the facility and available equipment", () => {
    const input = { minutes: 20, facility: "range" as const, now, goal: { id: "carry", title: "Carry", kinds: ["club-gapping"] as const } };
    expect(compilePractice(input).drills.map((d) => d.kind)).toEqual(["approach-random"]);
    expect(compilePractice({ ...input, clubs, measureCarry: true }).drills[0].kind).toBe("club-gapping");
    expect(compilePractice({ ...input, facility: "green", needs: ["lag-putting"] }).drills[0].kind).toBe("lag-putting");
  });

  it("rotates away from recent successful work but can prioritize a recorded struggle", () => {
    const input = { minutes: 10, facility: "green" as const, now };
    const routine = compilePractice(input);
    expect(routine.drills[0].kind).toBe("putting-ladder");
    const drill = routine.drills[0];
    const date = now.toISOString();
    const attempts = buildSets(drill).flatMap((set) => Array.from({ length: set.reps }, (_, index) => ({
      id: `${set.key}/${index}`, drillId: drill.id, made: true, score: null, value: null, unit: "ft", target: set.label,
      measurements: { set: set.key }, note: "", createdAt: date
    })));
    const session: PracticeSession = { id: "played", routineId: routine.id, routineName: routine.name, notes: "",
      startedAt: date, completedAt: date, createdAt: date, updatedAt: date, routineSnapshotSource: "recorded", routineSnapshot: routine, attempts };
    for (const [made, preferred] of [[true, "lag-putting"], [null, "lag-putting"], [false, "putting-ladder"]] as const) {
      expect(compilePractice({ ...input, sessions: [{ ...session, attempts: session.attempts.map((a) => ({ ...a, made })) }] }).drills[0].kind).toBe(preferred);
    }
  });

  it("version-locks all six benchmarks, separates conditions, and repeats one approach sequence", () => {
    for (const kind of benchmarkKinds) {
      const [turf, mat] = benchmarkConditions[kind];
      const drill = buildBenchmark(kind, turf, now, clubs, "My Course and Ball")!.drills[0];
      expect(comparableKey(drill)).toBe(comparableKey(buildBenchmark(kind, turf, new Date(), clubs, "My Course and Ball")!.drills[0]));
      expect(comparableKey(drill)).not.toBe(comparableKey(buildBenchmark(kind, turf, now, clubs, "Other Ball")!.drills[0]));
      if (mat) expect(comparableKey(drill)).not.toBe(comparableKey(buildBenchmark(kind, mat, now, clubs, "My Course and Ball")!.drills[0]));
      expect(comparableKey(drill)).not.toBe(comparableKey({ ...drill, settings: { ...drill.settings, benchmark: null } }));
      const config = readConfig(drill);
      if (config.kind === "approach-random") {
        expect(Array.from({ length: 6 }, (_, n) => approachTarget("x", drill.id, n, config))).toEqual([80, 120, 160, 100, 140, 80]);
        expect(approachTarget("new session", drill.id, 0, config)).toBe(80);
      }
    }
  });

  it("rejects surfaces that do not support the protocol", () => {
    expect(buildBenchmark("club-gapping", "Indoor · Putting Surface", now, clubs, "My Setup")).toBeNull();
    expect(buildBenchmark("up-and-down", "Indoor · Mat", now, clubs, "My Setup")).toBeNull();
    expect(buildBenchmark("lag-putting", "Outdoor · Mat", now, clubs, "My Setup")).toBeNull();
  });
});
