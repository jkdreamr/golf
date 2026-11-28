import { describe, expect, it } from "vitest";
import type { HoleRecord, Round } from "../domain/types";
import { getScoreToPar, summarizePerformance } from "./engine";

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
