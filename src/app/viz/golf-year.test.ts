import { describe, expect, it } from "vitest";
import { DEMO_JOURNAL, DEMO_PRACTICE, DEMO_ROUNDS } from "../../data/demo";
import { golfYears, monthAngle, roundBand, yearHighlights } from "./golf-year-data";

describe("Golf year", () => {
  it("keeps only complete activity and positions leap-day marks in February", () => {
    const session = { ...DEMO_PRACTICE[0], startedAt: "2024-02-29", completedAt: "2024-02-29" };
    const note = { ...DEMO_JOURNAL[0], kind: "lesson" as const, date: "2024-02-29" };
    const rounds = [{ ...DEMO_ROUNDS[0], status: "abandoned" as const, startedAt: "2024-02-29" }];
    const rows = golfYears(rounds, [session, { ...session, completedAt: null }], [note, { ...note, date: "invalid" }]).get(2024)!;
    expect(rows[1]).toMatchObject({ practice: 1, rounds: 0, records: [{ kind: "practice" }, { kind: "lesson" }] });
    expect(rows[1].records[0].angle).toBeGreaterThan(monthAngle(2024, 1));
    expect(rows[1].records[0].angle).toBeLessThan(monthAngle(2024, 2));
  });

  it("does not place partial scores on a score-to-par ring or treat unknown as even", () => {
    const round = { ...DEMO_ROUNDS[0], startedAt: "2024-02-01", holes: DEMO_ROUNDS[0].holes.slice(0, 1) };
    const item = golfYears([round], [], []).get(2024)![1].records[0];
    expect(item).toMatchObject({ kind: "round", score: null, toPar: null });
    expect(roundBand(null)).toBe(0);
    expect(roundBand(0)).toBe(4);
  });

  it("counts consecutive Monday-based weeks once and excludes missing highlights", () => {
    const days = ["2024-03-04", "2024-03-10", "2024-03-11", "2024-03-25"];
    const rows = golfYears([], days.map((date, index) => ({ ...DEMO_PRACTICE[0], id: String(index), startedAt: date, completedAt: date })), []).get(2024)!;
    expect(yearHighlights(rows)).toEqual({ best: undefined, busiest: 2, longest: 2 });
    expect(golfYears([], [], []).size).toBe(0);
  });
});
