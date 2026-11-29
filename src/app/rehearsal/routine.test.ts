import { describe, expect, it } from "vitest";
import type { HoleMap } from "../../data/course-catalog";
import type { PracticeSession, Round } from "../../domain/types";
import { catalogTees, courseTargets, measuredClubs, recordedTees } from "../../intelligence/scenarios";
import { approachTarget } from "../../practice/plan";
import { readConfig } from "../../practice/protocols";
import { comparableResults } from "../../practice/results";
import { makeRehearsal } from "./routine";

const now = new Date("2026-03-10");
const map = (number: number, par: number, length: number) => ({ number, par, length }) as HoleMap;
const maps = [map(1, 4, 390), map(2, 3, 175), map(3, 4, 380)];
const scorecard = { tees: [{ id: "white", name: "White", yardages: [365, 152], pars: [4, 3] }] };
const previous = { id: "round", status: "complete", teeName: "White", startedAt: "2026-03-08",
  holes: [{ number: 1, played: true, greenInRegulation: false, yardage: 369, par: 4 }] } as Round;
const [tee] = catalogTees(scorecard, [previous]);
const date = "2026-03-01";
const session: PracticeSession = { id: "practice", routineId: "gapping", routineName: "Gapping", routineSnapshotSource: "recorded",
  startedAt: date, completedAt: date, createdAt: date, updatedAt: date, notes: "",
  routineSnapshot: { id: "gapping", name: "Gapping", description: "", category: "Bag", isSystem: false, createdAt: date, updatedAt: date,
    drills: [{ id: "test", kind: "club-gapping", name: "Club Gapping", notes: "", target: null, unit: "yd", settings: {} }] },
  attempts: [200, 230, 210].map((carry, i) => ({ id: String(i), drillId: "test", unit: "yd", value: carry,
    note: "", target: "Driver", made: null, score: null, measurements: { club: "Driver", carry }, createdAt: date })) };
const input = { maps, tee, history: [previous], sessions: [session], teeClub: "Driver", focus: "greens" as const };

describe("course rehearsal", () => {
  it("uses tee lengths before mapped lengths, measured carry, and recorded misses without inferring a recorded shot", () => {
    const [first, second, third] = courseTargets(input);
    expect(first).toMatchObject({ hole: 1, yards: 155, source: "Verified Scorecard", recordedCarry: 210, carrySamples: 3, misses: 1, opportunities: 1, recordId: "round" });
    expect(second).toMatchObject({ hole: 2, yards: 152, recordedCarry: null, opportunities: 0 });
    expect(third).toMatchObject({ hole: 3, yards: 170, source: "Mapped Estimate" });
    const routine = makeRehearsal({ courseId: "course", courseName: "Test", teeName: "White", targets: [first, second, third], minutes: 30, now });
    expect(routine.drills[0].settings.rehearsalRecord).toBe("round");
    expect(routine.drills.reduce((total, drill) => total + Number(drill.settings.plannedMinutes), 0)).toBeLessThanOrEqual(30);
    const config = readConfig(routine.drills[0]);
    if (config.kind !== "approach-random") throw new Error("Expected an approach config");
    expect(approachTarget("first", routine.drills[0].id, 3, config)).toBe(155);
  });

  it("uses actual recorded tee cards and falls back to par threes or generic without carry", () => {
    expect(recordedTees([previous])[0]).toMatchObject({ name: "White", source: "Recorded Scorecard", yardages: [369] });
    expect(courseTargets({ ...input, tee: undefined, sessions: [] })).toMatchObject([{ hole: 2, yards: 175, source: "Mapped Estimate" }]);
    expect(courseTargets({ ...input, tee: undefined, maps: [], sessions: [] })).toMatchObject([{ type: "Generic", yards: null }]);
    expect(courseTargets({ ...input, focus: "fairways" })[0]).toMatchObject({ type: "Tee Shot", yards: 210 });
  });

  it("prefers verified tee data over recorded distances for the same tee", () => {
    expect(catalogTees(scorecard, [previous, { ...previous, teeName: "Blue", teeId: "blue" }])).toEqual([
      { ...scorecard.tees[0], source: "Verified Scorecard" },
      expect.objectContaining({ id: "blue", source: "Recorded Scorecard" })
    ]);
    expect(catalogTees(undefined, [previous])[0].yardages).toEqual([369]);
  });

  it("does not use other tees or inferred practice snapshots as evidence", () => {
    const differentTee = { ...previous, teeName: "Blue" };
    expect(courseTargets({ ...input, history: [differentTee] })[0].opportunities).toBe(0);
    expect(courseTargets({ ...input, sessions: [{ ...session, routineSnapshotSource: "legacy-inferred" }] })).toMatchObject([{ hole: 2, yards: 152 }]);
  });

  it("uses only the latest comparable carry setup for each club", () => {
    const carry = (id: string, day: string, condition: string, yards: number): PracticeSession => ({
      ...session, id, startedAt: day, completedAt: day,
      routineSnapshot: { ...session.routineSnapshot!, drills: [
        { ...session.routineSnapshot!.drills[0], settings: { benchmark: "1", conditions: condition } }
      ] },
      attempts: [{ ...session.attempts[0], id, createdAt: day, measurements: { club: "Driver", carry: yards } }]
    });
    expect(measuredClubs([
      carry("a", "2026-02-01", "Indoor mat", 240),
      carry("b", "2026-03-01", "Outdoor turf", 200),
      carry("c", "2026-03-03", "Outdoor turf", 210)
    ])).toMatchObject([{ club: "Driver", median: 205, n: 2 }]);
  });

  it("compares equal yardages independently by hole and tee, even within one session", () => {
    const targets = courseTargets({
      ...input, maps: [map(1, 3, 150), map(2, 3, 150)], tee: undefined, history: [], sessions: []
    });
    const makeRoutine = (teeId: string) => makeRehearsal({
      courseId: "course", courseName: "Test", teeId, teeName: "White", targets, minutes: 20, now
    });
    const routine = makeRoutine("front-white");
    const [first, second] = routine.drills;
    const completed: PracticeSession = {
      ...session, routineSnapshot: routine,
      attempts: [first, second].map((drill, i) => ({
        ...session.attempts[i], drillId: drill.id, value: null, made: i === 0, target: "150 yd",
        measurements: { set: "approach", target: 150 }
      }))
    };
    expect(comparableResults([completed], first)[0]?.summary.rate).toEqual({ hits: 1, recorded: 1 });
    expect(comparableResults([completed], second)[0]?.summary.rate).toEqual({ hits: 0, recorded: 1 });
    expect(comparableResults([completed], makeRoutine("back-white").drills[1])).toEqual([]);
  });
});
