import { describe, expect, it } from "vitest";
import type { PracticeAttempt, PracticeDrill, PracticeRoutine, PracticeSession } from "../domain/types";
import { approachTarget, currentSet, drillProgress, nextCursor, sessionPlan } from "./plan";
import { comparableKey, defaultDrill, plannedCount, readConfig, writeConfig } from "./protocols";
import { bestRate, clubGaps, comparableResults, isNewBest, personalBests, summarizeDrill } from "./results";
import { canResume, sessionRoutine } from "./session";

const drill = (id: string, kind: PracticeDrill["kind"], settings: PracticeDrill["settings"] = {}, target: number | null = null): PracticeDrill =>
  ({ id, name: id, kind, target, unit: "", notes: "", settings });
const routine = (drills: PracticeDrill[]): PracticeRoutine => ({ id: "r1", name: "Combine", category: "Mixed", description: "", drills, isSystem: false, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" });
let n = 0;
const attempt = (drillId: string, made: boolean | null, measurements: PracticeAttempt["measurements"] = {}, value: number | null = null): PracticeAttempt =>
  ({ id: `a${n++}`, drillId, made, score: null, value, unit: value === null ? "" : "yd", target: "", measurements, note: "", createdAt: "2026-01-01T00:00:00.000Z" });
const session = (id: string, r: PracticeRoutine, attempts: PracticeAttempt[], extra: Partial<PracticeSession> = {}): PracticeSession => ({
  id, routineId: r.id, routineName: r.name, routineSnapshot: structuredClone(r), routineSnapshotSource: "recorded", startedAt: `2026-01-0${id.slice(-1)}T10:00:00.000Z`,
  completedAt: `2026-01-0${id.slice(-1)}T11:00:00.000Z`, attempts, notes: "", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", ...extra
});

const ladder = drill("ladder", "putting-ladder", { distances: "3,6", reps: 2 }, 1);
const lag = drill("lag", "lag-putting", { distances: "30", reps: 2 }, 3);
const wedge = drill("wedge", "wedge-matrix", { clubs: "SW,LW", swings: "half,full", reps: 2 });

describe("practice plan", () => {
  it("progresses across every drill, not only the first", () => {
    const r = routine([ladder, lag]);
    const keyed = (made: boolean, set: string) => attempt("ladder", made, { set });
    let plan = sessionPlan(r, { attempts: [], cursor: null });
    expect(plan.current?.drill.id).toBe("ladder");
    plan = sessionPlan(r, { attempts: [keyed(true, "d0:3"), keyed(false, "d0:3"), keyed(true, "d1:6"), keyed(true, "d1:6")], cursor: null });
    expect(plan.drills[0].done).toBe(true);
    expect(plan.current?.drill.id).toBe("lag");
    expect(plan.recorded).toBe(4);
    expect(plan.planned).toBe(6);
    expect(plan.complete).toBe(false);
  });

  it("honours an explicit cursor and skipped drills", () => {
    const r = routine([ladder, lag, wedge]);
    const plan = sessionPlan(r, { attempts: [], cursor: { drillId: "wedge", skipped: ["lag"] } });
    expect(plan.current?.drill.id).toBe("wedge");
    expect(nextCursor(plan, "wedge", { drillId: "wedge", skipped: ["lag"] }).drillId).toBe("ladder");
    expect(sessionPlan(r, { attempts: [], cursor: { drillId: "x", skipped: ["ladder", "lag", "wedge"] } }).complete).toBe(true);
  });

  it("assigns legacy attempts without set keys in order and keyed attempts to their set", () => {
    const progress = drillProgress(ladder, [attempt("ladder", true), attempt("ladder", false, { set: "d1:6" }), attempt("ladder", true)]);
    expect(progress.sets[0].attempts).toHaveLength(2);
    expect(progress.sets[1].attempts).toHaveLength(1);
    expect(currentSet(progress).key).toBe("d1:6");
    expect(currentSet(progress, "d0:3").key).toBe("d1:6");
  });

  it("produces the same approach target for the same shot after resume or undo", () => {
    const config = { min: 80, max: 200, step: 10 };
    const sequence = Array.from({ length: 10 }, (_, i) => approachTarget("s1", "d", i, config));
    expect(Array.from({ length: 10 }, (_, i) => approachTarget("s1", "d", i, config))).toEqual(sequence);
    expect(sequence.every((value) => value >= 80 && value <= 200 && value % 10 === 0)).toBe(true);
    expect(sequence.some((value, i) => i > 0 && value === sequence[i - 1])).toBe(false);
  });
});

describe("protocols", () => {
  it("reads legacy system settings and round-trips edited configs", () => {
    const legacyWedge = readConfig(drill("w", "wedge-matrix", { distances: "40,60,80,100", swings: "half,three-quarter,full" }));
    expect(legacyWedge).toMatchObject({ clubs: ["PW", "GW", "SW", "LW"], swings: ["Half", "Three-quarter", "Full"], reps: 3 });
    for (const kind of ["putting-ladder", "lag-putting", "up-and-down", "wedge-matrix", "approach-random", "club-gapping", "custom"] as const) {
      const made = defaultDrill(kind);
      expect(readConfig({ ...made, ...writeConfig(readConfig(made)) })).toEqual(readConfig(made));
      expect(plannedCount(readConfig(made))).toBeGreaterThan(0);
    }
    expect(comparableKey(lag)).not.toBe(comparableKey({ ...lag, target: 6 }));
  });
});

describe("practice results", () => {
  it("excludes unknown outcomes from denominators and keeps zero", () => {
    const summary = summarizeDrill(drillProgress(ladder, [attempt("ladder", false, { set: "d0:3" }), attempt("ladder", null, { set: "d0:3" })]));
    expect(summary.rate).toEqual({ hits: 0, recorded: 1 });
    expect(summary.rows[0].rate).toEqual({ hits: 0, recorded: 1 });
  });

  it("averages wedge carries per club and swing and gaps clubs by median carry", () => {
    const summary = summarizeDrill(drillProgress(wedge, [attempt("wedge", null, { set: "SW|Half", carry: 50 }, 50), attempt("wedge", null, { set: "SW|Half", carry: 54 }, 54)]));
    expect(summary.cells.find((cell) => cell.key === "SW|Half")).toMatchObject({ n: 2, mean: 52, low: 50, high: 54 });
    expect(summary.cells.find((cell) => cell.key === "LW|Full")).toMatchObject({ n: 0, mean: null });
    const gapping = drill("gap", "club-gapping", { clubs: "7i,8i", shots: 2 });
    const cells = summarizeDrill(drillProgress(gapping, [
      attempt("gap", null, { set: "7i", carry: 160, total: 170 }), attempt("gap", null, { set: "7i", carry: 164, total: null }),
      attempt("gap", null, { set: "8i", carry: 150, total: 158 })
    ])).cells;
    expect(cells[0]).toMatchObject({ mean: 162, total: 170 });
    expect(clubGaps(cells)).toEqual([{ from: "7i", to: "8i", gap: 12 }]);
  });

  it("compares only finished sessions with the same recorded protocol", () => {
    const r = routine([lag]);
    const inside = (made: boolean) => attempt("lag", made, { set: "d0:30" });
    const older = session("s1", r, [inside(true), inside(false)]);
    const better = session("s2", r, [inside(true), inside(true)]);
    const legacy = session("s3", r, [inside(true), inside(true)], { routineSnapshotSource: "legacy-inferred" });
    const changed = session("s4", routine([{ ...lag, target: 6 }]), [inside(true), inside(true)]);
    const open = session("s5", r, [inside(true), inside(true)], { completedAt: null });
    const results = comparableResults([older, better, legacy, changed, open], lag);
    expect(results.map((item) => item.session.id)).toEqual(["s2", "s1"]);
    expect(bestRate(results)?.session.id).toBe("s2");
    const current = summarizeDrill(drillProgress(lag, [inside(true), inside(true)]));
    expect(isNewBest(current, results)).toBe(false);
    expect(isNewBest(current, [results[1]])).toBe(true);
    expect(personalBests([older, better, legacy], () => "Lag", () => "")).toHaveLength(1);
  });

  it("never resumes a legacy session against the current routine", () => {
    const r = routine([lag]);
    expect(canResume(session("s1", r, [], { completedAt: null }))).toBe(true);
    const legacy = session("s2", r, [], { completedAt: null, routineSnapshotSource: "legacy-inferred" });
    expect(sessionRoutine(legacy)).toBeNull();
    expect(canResume(legacy)).toBe(false);
  });
});
