import { describe, expect, it } from "vitest";
import type { DrillKind, HoleRecord, PracticeAttempt, PracticeSession, Round } from "../domain/types";
import { carryDistributions } from "./clubs";
import { comparePracticeToCourse } from "./comparisons";
import { courseTendencies } from "./courses";
import { FIRST_PUTT_DISTANCE, playedHoles, practiceFacts, roundFacts } from "./facts";
import { evaluateGoal, suggestGoals } from "./goals";
import { puttingProfiles, threePuttRate } from "./putting";
import { threePuttScenario } from "./scenarios";

const now = "2025-02-01T00:00:00Z";

function date(day: number) {
  return new Date(Date.UTC(2025, 0, day)).toISOString();
}

function round(day: number, holes: Partial<HoleRecord>[], holeCount: Round["holeCount"] = 18, patch: Partial<Round> = {}): Round {
  return {
    id: `round-${day}`, courseId: null, courseName: "Test Course", teeId: null, teeName: "", holeCount,
    startedAt: date(day), completedAt: date(day), status: "complete", classification: "casual", tournamentMode: false,
    templateId: "default", templateName: "Default", templateFields: [], notes: "", tags: [], createdAt: date(day), updatedAt: date(day),
    holes: holes.map((values, index) => ({
      number: index + 1, par: 4, yardage: null, played: true, score: 4, putts: null, fairway: null, greenInRegulation: null,
      approachMiss: null, penalties: null, customValues: {}, note: "", ...values
    })),
    ...patch
  };
}

function session(day: number, kind: DrillKind, attempts: Partial<PracticeAttempt>[]): PracticeSession {
  return {
    id: `session-${day}`, routineId: kind, routineName: kind, startedAt: date(day), completedAt: date(day),
    routineSnapshotSource: "recorded", routineSnapshot: {
      id: kind, name: kind, category: kind, description: "", isSystem: false, createdAt: date(day), updatedAt: date(day),
      drills: [{ id: kind, name: kind, kind, target: null, unit: "", notes: "", settings: {} }]
    },
    attempts: attempts.map((values, index) => ({
      id: `attempt-${day}-${index + 1}`, drillId: kind, made: null, score: null, value: null, unit: "", target: "",
      measurements: {}, note: "", createdAt: date(day), ...values
    })),
    notes: "", createdAt: date(day), updatedAt: date(day)
  };
}

const repeat = <T,>(length: number, value: T) => Array.from({ length }, () => value);

describe("recorded facts and eligible opportunities", () => {
  it("keeps unknown, numeric zero, and recorded misses distinct", () => {
    const source = round(1, [
      { putts: null, greenInRegulation: null },
      { putts: 0, penalties: 0, greenInRegulation: false, score: 5 },
      { putts: 3, greenInRegulation: true },
      { putts: 3, greenInRegulation: true, played: false }
    ]);
    const { rate, per18 } = threePuttRate([source]);
    expect(rate).toMatchObject({ n: 2, eligible: 3, value: 0.5, provenance: ["hole-record"] });
    expect(rate.evidence.map(({ id, holeNumber }) => [id, holeNumber])).toEqual([["round-1", 1], ["round-1", 2], ["round-1", 3]]);
    expect(per18.value).toBe(9);
    expect(evaluateGoal("penalties", [source], [], now).recent).toMatchObject({ value: 0, n: 1, eligible: 3 });
    expect(evaluateGoal("greens", [source], [], now).recent).toMatchObject({ value: 0.5, n: 2, eligible: 3 });
    expect(evaluateGoal("scrambling", [source], [], now).recent).toMatchObject({ value: 0, n: 1, eligible: 1 });
  });

  it("does not fabricate holes from totals or analyze active and abandoned rounds", () => {
    const aggregate = round(1, [{ putts: 3 }], 9, { aggregate: { holesPlayed: 9, strokes: 46, par: 36, putts: 0, penalties: null } });
    const rounds = [aggregate, round(2, [{ putts: 3 }], 9, { status: "in-progress" }), round(3, [{ putts: 3 }], 9, { status: "abandoned" })];
    const facts = roundFacts(rounds);
    expect(facts).toHaveLength(1);
    expect(facts[0]).toMatchObject({ provenance: "aggregate-round", evidence: { id: "round-1", kind: "round" } });
    expect(playedHoles(facts)).toEqual([]);
    expect(threePuttRate(rounds).rate).toMatchObject({ value: null, n: 0, eligible: 0 });
    expect(courseTendencies(rounds)[0].puttsPerHole).toMatchObject({
      value: 0, n: 9, evidence: [{ id: "round-1", kind: "round" }], provenance: ["aggregate-round"]
    });
  });
});

describe("putting, comparisons, and scenarios", () => {
  it("fits a weighted, non-increasing model only after enough observations across buckets", () => {
    const attempts = [
      ...repeat(10, { value: 3, unit: "ft", made: false }),
      ...repeat(20, { value: 6, unit: "ft", made: true }),
      ...repeat(10, { value: 8, unit: "ft", made: false })
    ];
    const sparse = puttingProfiles([], [session(1, "putting-ladder", attempts.slice(1))]).practice;
    expect(sparse).toMatchObject({ n: 39, model: null, sufficiency: { sufficient: false } });
    expect(puttingProfiles([], [session(1, "putting-ladder", repeat(40, attempts[0]))]).practice.model).toBeNull();
    const { course, practice } = puttingProfiles([], [session(1, "putting-ladder", attempts)]);
    expect(course.model).toBeNull();
    expect(practice.buckets.slice(0, 3).map(({ value }) => value)).toEqual([0, 1, 0]);
    expect(practice.model?.points.map(({ value }) => value)).toEqual([2 / 3, 2 / 3, 0]);
    expect(practice.model?.points[0]).toMatchObject({ n: 30, evidence: expect.arrayContaining([expect.objectContaining({ id: "attempt-1-1" })]) });
  });

  it("compares matching distances, never lag target hits, and reports missing on-course distances", () => {
    const putting = session(1, "putting-ladder", [{ value: 3, unit: "ft", made: false }, { value: 3, unit: "ft", made: null }]);
    const lag = session(2, "lag-putting", [{ value: 3, unit: "ft", made: true, target: "3 ft · inside" }]);
    const source = round(3, [
      { putts: 1, customValues: { [FIRST_PUTT_DISTANCE]: 3 } },
      { putts: null, customValues: { [FIRST_PUTT_DISTANCE]: 3 } },
      { putts: 2, customValues: { [FIRST_PUTT_DISTANCE]: "3" } }
    ]);
    expect(comparePracticeToCourse([], [putting])[0]).toMatchObject({
      comparable: false, reason: "First-putt distance isn't recorded on the course yet"
    });
    const [first, second] = comparePracticeToCourse([source], [putting, lag]);
    expect(first).toMatchObject({ comparable: true, delta: -1, course: { n: 1, eligible: 2 }, practice: { n: 1, eligible: 2 } });
    expect(first.evidence.map(({ id }) => id)).toEqual(["round-3", "round-3", "attempt-1-1", "attempt-1-2"]);
    expect(second).toMatchObject({ comparable: false, delta: null });
  });

  it("shows the hypothetical savings and refuses missing results and invalid targets", () => {
    const { rate, per18 } = threePuttRate([round(1, [{ putts: 2 }, { putts: 3 }])]);
    expect(threePuttScenario(rate, 3)).toMatchObject({
      strokesPer18: 6, n: 2, assumptions: [expect.stringContaining("one stroke"), expect.stringContaining("hypothetical")],
      arithmetic: [expect.stringContaining("× 18"), expect.stringContaining("fewer"), expect.stringContaining("6 strokes")],
      evidence: rate.evidence
    });
    expect(threePuttScenario(per18, 10).strokesPer18).toBe(0);
    expect(threePuttScenario(per18, -1).strokesPer18).toBeNull();
    expect(threePuttScenario(threePuttRate([]).rate, 3).strokesPer18).toBeNull();
  });
});

describe("carry and course distributions", () => {
  it("keeps carry, total, clubs, and wedge swings distinct and limits small-sample statistics", () => {
    const driver = [100, 110, 120, 130, 140].map((carry) => ({ unit: "yd", measurements: { club: "Driver", carry, total: carry + 30 } }));
    const gapping = session(1, "club-gapping", [...driver, { unit: "yd", measurements: { club: "Driver", carry: null } }]);
    const wedges = session(2, "wedge-matrix", [
      { unit: "yd", measurements: { target: 40, swing: "Half", carry: 35 } },
      { unit: "yd", measurements: { target: 40, swing: "half", carry: 45 } },
      { unit: "yd", measurements: { target: 40, swing: "Full", carry: 40 } },
      { unit: "m", measurements: { target: 40, swing: "Full", carry: 42 } }
    ]);
    const [club, full, half] = carryDistributions([gapping, wedges]);
    expect(club).toMatchObject({ n: 5, eligible: 6, mean: 120, median: 120, p10: 104, p90: 136, range: { min: 100, max: 140 } });
    expect(club.sd).toBeCloseTo(Math.sqrt(250));
    expect(club.latestDate).toBe(date(1));
    expect(full).toMatchObject({ n: 1, median: 40, sd: null });
    expect(half).toMatchObject({ n: 2, targetYards: 40, mean: 40, p10: null, range: null });
    expect(half.evidence[0]).toMatchObject({ id: "attempt-2-1", sessionId: "session-2" });
    expect(carryDistributions([])).toEqual([]);
  });

  it("does not mix 9- and 18-hole rounds or equate a partial score-to-par with a full one", () => {
    const rounds = [
      ...[1, 2, 3].map((day) => round(day, repeat(9, { score: 5, putts: 2 }), 9)),
      round(4, repeat(18, { putts: 3 })),
      round(5, repeat(9, { score: 7 })),
      round(6, repeat(18, { par: null }))
    ];
    const [nine, eighteen] = courseTendencies(rounds);
    expect(nine).toMatchObject({ holeCount: 9, n: 3, scoreToPar: { value: 9, n: 3 }, tendency: { sufficient: true } });
    expect(eighteen).toMatchObject({ holeCount: 18, n: 3, scoreToPar: { value: 0, n: 1, eligible: 3 }, tendency: { sufficient: false } });
  });
});

describe("focus goal windows", () => {
  it("keeps sparse goals selectable without assigning a weakness", () => {
    const result = suggestGoals([round(1, [{ putts: 3 }])], [], now);
    expect(result.suggested).toEqual([]);
    expect(result.selectable.find(({ id }) => id === "three-putts")).toMatchObject({
      baseline: { value: null }, recent: { value: 18, n: 1 }, sufficiency: { sufficient: false }
    });
  });

  it("keeps chronological baseline and recent records separate and rates against the golfer’s own baseline", () => {
    const rounds = [
      round(1, repeat(18, { putts: 0 })),
      ...[2, 3, 4, 5, 6].map((day) => round(day, repeat(18, { putts: 3 }))),
      round(5, repeat(9, { putts: 1 }), 9),
      round(36, repeat(18, { putts: 1 }))
    ];
    rounds[6].id = "nine";
    const result = suggestGoals([...rounds].reverse(), [], now);
    expect(result.suggested).toHaveLength(1);
    const [suggestion] = result.suggested;
    expect(suggestion).toMatchObject({ n: 108, priority: 1, goal: {
      id: "three-putts", baseline: { value: 0, n: 18 }, recent: { value: 18, n: 90 },
      sufficiency: { sufficient: true }, practiceRequest: { goalId: "three-putts", minutes: 30, drillKinds: ["lag-putting", "putting-ladder"] }
    } });
    expect(suggestion.evidence.map(({ id }) => id)).not.toContain("nine");
    expect(suggestion.goal.trend.map(({ id }) => id)).toEqual(["round-1", "round-2", "round-3", "round-4", "round-5", "round-6"]);
  });

  it("uses measured lag leaves and comparable wedge targets, not result flags or starting distances", () => {
    const recorded = (day: number, leave: number) => session(day, "lag-putting", repeat(10, { unit: "ft", value: 20, measurements: { leaveDistance: leave } }));
    const lag = [recorded(1, 0), ...[2, 3, 4].map((day) => recorded(day, 2))];
    const legacyFlag = session(5, "lag-putting", [{ unit: "ft", value: 20, target: "20 ft · inside", made: true }]);
    expect(practiceFacts([legacyFlag]).putting[0]).toMatchObject({ distanceFeet: 20, leaveFeet: null, made: null });
    expect(evaluateGoal("lag-putting", [], [...lag, legacyFlag], now)).toMatchObject({
      baseline: { value: 0, n: 10 }, recent: { value: 2, n: 30, eligible: 31 }, sufficiency: { sufficient: true }
    });
    const wedge = session(6, "wedge-matrix", [
      { unit: "yd", measurements: { target: 40, swing: "half", carry: 35 } },
      { unit: "yd", measurements: { target: 40, swing: "Half", carry: 42 } },
      { unit: "yd", measurements: { target: 60, swing: "half", carry: 90 } }
    ]);
    expect(evaluateGoal("wedge-distance", [], [wedge], now).recent).toMatchObject({ value: 3.5, n: 2, unit: "yd" });
  });
});
