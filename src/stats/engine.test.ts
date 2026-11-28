import { describe, expect, it } from "vitest";
import type { HoleRecord, Round } from "../domain/types";
import { getScoreToPar, summarizePerformance } from "./engine";
import { approachEvidence, firstPuttResults, holePatterns, measurementRange, recentApproachObservation } from "./explorer";

function hole(number: number, patch: Partial<HoleRecord> = {}): HoleRecord {
  return {
    number,
    par: 4,
    yardage: null,
    played: true,
    score: null,
    putts: null,
    fairway: null,
    greenInRegulation: null,
    approachMiss: null,
    penalties: null,
    customValues: {},
    note: "",
    ...patch
  };
}

function round(id: string, holes: HoleRecord[], status: Round["status"] = "complete"): Round {
  return {
    id,
    courseId: null,
    courseName: "Test course",
    teeId: null,
    teeName: "",
    holeCount: 9,
    startedAt: "2025-01-01T12:00:00.000Z",
    completedAt: null,
    status,
    classification: "casual",
    tournamentMode: false,
    templateId: "essential",
    templateName: "Essential",
    templateFields: [],
    holes,
    notes: "",
    tags: [],
    createdAt: "2025-01-01T12:00:00.000Z",
    updatedAt: "2025-01-01T12:00:00.000Z"
  };
}

describe("summarizePerformance", () => {
  it("weights rates by recorded opportunities and excludes missing data", () => {
    const one = round("one", [
      hole(1, { par: 3, score: 3, fairway: "left", greenInRegulation: false, putts: 2 }),
      hole(2, { par: 4, score: 4, fairway: "hit", greenInRegulation: true, putts: 2 }),
      hole(3, { par: 5, score: 7, fairway: null, greenInRegulation: null, putts: 2 })
    ]);
    const two = round("two", [
      hole(1, { par: 4, score: 5, fairway: "right", greenInRegulation: false, putts: 3, penalties: 0 }),
      hole(2, { par: 4, score: 4, fairway: "hit", greenInRegulation: true, putts: 2 })
    ]);

    const summary = summarizePerformance([one, two]);
    expect(summary.scoring.average).toBe(4.6);
    expect(summary.fairways).toEqual({ hits: 2, recorded: 3, eligible: 4, percentage: 2 / 3 });
    expect(summary.greens).toEqual({ hits: 2, recorded: 4, eligible: 5, percentage: 0.5 });
    expect(summary.scrambling).toEqual({ hits: 1, recorded: 2, eligible: 2, percentage: 0.5 });
    expect(summary.putts).toMatchObject({ total: 11, recorded: 5, eligible: 5, average: 2.2 });
    expect(summary.penalties).toMatchObject({ total: 0, recorded: 1, eligible: 5, average: 0 });
  });

  it("keeps false and zero distinct from missing, and ignores unplayed holes", () => {
    const r = round("partial", [
      hole(1, { par: 4, played: true, fairway: "left", greenInRegulation: false, score: 4, penalties: 0 }),
      hole(2, { par: 4, played: true, fairway: null, greenInRegulation: null, score: 0 }),
      hole(3, { par: 4, played: false, fairway: "hit", greenInRegulation: true, score: 3 })
    ], "in-progress");

    const summary = summarizePerformance([r]);
    expect(summary.holesPlayed).toBe(2);
    expect(summary.fairways).toMatchObject({ hits: 0, recorded: 1, eligible: 2 });
    expect(summary.greens).toMatchObject({ hits: 0, recorded: 1, eligible: 2 });
    expect(summary.scoring).toMatchObject({ total: 4, recorded: 2 });
    expect(summary.penalties).toMatchObject({ total: 0, recorded: 1 });
  });

  it("does not infer putting or scrambling values from unrelated fields", () => {
    const r = round("empty", [hole(1, { greenInRegulation: false, score: null, putts: null })]);
    const summary = summarizePerformance([r]);
    expect(summary.scrambling).toEqual({ hits: 0, recorded: 0, eligible: 1, percentage: null });
    expect(summary.putts.average).toBeNull();
  });
});

describe("getScoreToPar", () => {
  it("uses only played holes with known scores and pars", () => {
    const r = round("partial", [
      hole(1, { par: 4, score: 5 }),
      hole(2, { par: null, score: 4 }),
      hole(3, { par: 5, score: 4, played: false })
    ], "in-progress");
    expect(getScoreToPar(r)).toBe(1);
  });
});

describe("Game breakdowns", () => {
  it("uses source directions, excluding unplayed holes and explicit green hits", () => {
    const r = round("approach", [
      ...Array.from({ length: 4 }, (_, i) => hole(i + 1, { greenInRegulation: false, approachMiss: "short" })),
      hole(5, { approachMiss: "left" }),
      hole(6, { greenInRegulation: false }),
      hole(7, { greenInRegulation: true, approachMiss: "long" }),
      hole(8, { played: false, approachMiss: "short" }),
    ]);
    expect(approachEvidence([r])).toMatchObject({ eligible: 6 });
    expect(recentApproachObservation([r])).toMatchObject({ direction: "short", matches: Array(4).fill(expect.objectContaining({ round: r })) });
    expect(recentApproachObservation([round("sparse", [hole(1, { approachMiss: "short" })])])).toBeNull();
  });

  it("counts documented first putts only, and keeps missing outcomes out of make rates", () => {
    const r = round("putting", [
      hole(1, { putts: 1, customValues: { length: 4 } }), hole(2, { putts: 2, customValues: { length: 5 } }),
      hole(3, { putts: 0, customValues: { length: 5 } }), hole(4, { putts: null, customValues: { length: 6 } }), hole(5, { putts: 1 }),
    ]);
    r.templateFields = [{ id: "length", kind: "number", label: "First putt distance", unit: "ft", min: 0, max: null, choices: [] }];
    expect(firstPuttResults([r])[1]).toMatchObject({ hits: 1, recorded: 2, eligible: 3 });
    expect(firstPuttResults([{ ...r, templateFields: [{ ...r.templateFields[0], unit: "m" }] }]).every((result) => !result.recorded)).toBe(true);
  });

  it("keeps aggregate raw totals in trends without manufacturing hole positions", () => {
    const r: Round = { ...round("totals", []), aggregate: { holesPlayed: 9, strokes: 36, par: null, putts: 0, penalties: 0, greens: { hits: 5, recorded: 7 } }, teeName: "Blue" };
    expect(summarizePerformance([r]).scoring).toEqual({ total: 36, eligible: 9, recorded: 9, average: 4 });
    expect(summarizePerformance([r]).putts.average).toBe(0);
    expect(summarizePerformance([r]).scrambling).toEqual({ hits: 0, eligible: 2, recorded: 0, percentage: null });
    expect(getScoreToPar(r)).toBeNull();
    expect(holePatterns([r, { ...r, id: "totals-2" }])).toEqual([]);
    expect(measurementRange([100, 0, 80, 90])).toEqual({ min: 0, median: 85, max: 100 });
  });
});
