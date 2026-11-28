import { describe, expect, it } from "vitest";
import { contourFingerprint } from "./round-signature";

describe("round signature", () => {
  const hole = { number: 1, played: true, score: 4, par: 4, putts: 2, greenInRegulation: true };
  it("repeats exactly and changes with score, putts or GIR", () => {
    const shapes = contourFingerprint([hole], "round-a");
    expect(shapes).toHaveLength(7);
    expect(shapes.every((path) => /^M.+Z$/.test(path) && !path.includes("NaN"))).toBe(true);
    expect(contourFingerprint([hole], "round-a")).toEqual(shapes);
    for (const change of [{ score: 5 }, { putts: 0 }, { greenInRegulation: false }]) {
      expect(contourFingerprint([{ ...hole, ...change }], "round-a")).not.toEqual(shapes);
    }
  });
  it("does not invent a contour from an unplayed hole or unknown measurements", () => {
    expect(contourFingerprint([{ ...hole, played: false }])).toEqual([]);
    expect(contourFingerprint([{ ...hole, par: null, putts: null, greenInRegulation: null }])).toEqual([]);
  });
});
