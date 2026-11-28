import { describe, expect, it } from "vitest";
import { DEMO_ROUNDS } from "../../data/demo";
import { memoryGlyph, memoryVisits } from "./course-memory-data";

describe("Course memory", () => {
  it("uses yardage when recorded and falls back to recorded par", () => {
    expect(memoryGlyph(4, 300, 600)).toEqual({ width: 10, knownPar: true });
    expect(memoryGlyph(5, null, 600).width).toBeGreaterThan(memoryGlyph(3, null, 600).width);
    expect(memoryGlyph(null, 300, 600)).toEqual({ width: 10, knownPar: false });
    expect(memoryGlyph(3, NaN, 600)).toEqual(memoryGlyph(3, null, 600));
  });

  it("keeps visit range in the chart metric and leaves unrecorded visits unknown", () => {
    const round = DEMO_ROUNDS[0], hole = { ...round.holes[0], par: 4 };
    const visits = [{ round: { ...round, startedAt: "2025-05-01" }, hole: { ...hole, score: 3 } },
      { round: { ...round, startedAt: "2025-06-01" }, hole: { ...hole, score: 6 } }];
    expect(memoryVisits(visits, true)).toMatchObject({ best: -1, worst: 2, recent: [{ value: 2 }, { value: -1 }] });
    expect(memoryVisits(visits, false)).toMatchObject({ best: 3, worst: 6 });
    expect(memoryVisits([], true)).toEqual({ recent: [], best: null, worst: null });
  });
});
