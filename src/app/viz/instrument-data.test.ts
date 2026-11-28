import { describe, expect, it } from "vitest";
import { chartSamples } from "./instrument-fixtures";
import { localYear, percentiles, runningOutcomes, sessionRuns, wilson } from "./instrument-data";

describe("visualization facts", () => {
  it("leaves unknown rates out and gives sparse outcomes wide Wilson intervals", () => {
    expect(wilson(0, 0)).toBeNull();
    expect(wilson(0, 1)?.[0]).toBe(0);
    expect(wilson(1, 1)?.[0]).toBeCloseTo(.207);
    expect(wilson(1, 1)?.[1]).toBeCloseTo(1);
    expect(wilson(100, 100)?.[0]).toBeGreaterThan(.96);
  });
  it("keeps a recorded zero distinct from an empty or single-shot distribution", () => {
    expect(percentiles([])).toBeNull();
    expect(percentiles([0])).toEqual({ p10: 0, p25: 0, median: 0, p75: 0, p90: 0 });
    expect(percentiles([40, 10, 30, 20])).toEqual({ p10: 13, p25: 17.5, median: 25, p75: 32.5, p90: 37 });
  });
  it("excludes unknown outcomes from n and breaks a proven run across them", () => {
    const session = chartSamples[0];
    const seed = session.attempts[0];
    const attempts = [false, true, true, null, true].map((made, i) => ({ ...seed, made, id: String(i) }));
    expect(sessionRuns({ ...session, attempts }, seed.drillId)).toMatchObject({ best: 2, recorded: 4, made: 3 });
  });
  it("keeps timezone-free imported dates in their stated year", () => {
    expect(localYear("2025-01-01")).toBe(2025);
  });
  it("counts only recorded makes and misses in the running rate", () => {
    expect(runningOutcomes([])).toEqual([]);
    expect(runningOutcomes([null, false, true, null])).toEqual([
      { made: 0, recorded: 0, rate: null }, { made: 0, recorded: 1, rate: 0 },
      { made: 1, recorded: 2, rate: .5 }, { made: 1, recorded: 2, rate: .5 }
    ]);
  });
});
