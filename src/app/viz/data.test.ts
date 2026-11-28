import { describe, expect, it } from "vitest";
import { DEMO_ROUNDS } from "../../data/demo";
import type { Round } from "../../domain/types";
import { scoringTerrain, signatureFacts } from "./data";
import { signatureSectors } from "./round-signature";

const sample = DEMO_ROUNDS[0];

describe("visualization data", () => {
  it("distinguishes unplayed, zero putts, and unknown par", () => {
    const hole = sample.holes[0];
    expect(signatureFacts({ ...hole, played: false })).toEqual({ score: null, par: null, relative: null, putts: null, miss: null });
    expect(signatureFacts({ ...hole, par: null, putts: 0, greenInRegulation: true, approachMiss: "left" }))
      .toEqual({ score: hole.score, par: null, relative: null, putts: 0, miss: null });
  });

  it("uses raw scoring when one scored value has unknown par, and includes only complete rounds", () => {
    const missing = { ...sample, holes: [{ ...sample.holes[0], par: null }] };
    const output = scoringTerrain([missing, { ...sample, status: "in-progress" }], (date) => date);
    expect(output.toPar).toBe(false);
    expect(output.points).toMatchObject([{ value: sample.holes[0].score, recorded: 1 }]);
  });

  it("retains explicit aggregate par but does not create signature holes", () => {
    const aggregate: Round = { ...sample, holes: [], aggregate: { holesPlayed: 9, strokes: 40, par: 36, putts: null, penalties: null } };
    expect(scoringTerrain([aggregate], (date) => date)).toMatchObject({ toPar: true, points: [{ value: 4 / 9, recorded: 9 }] });
    expect(signatureSectors(aggregate)).toEqual([]);
  });

  it("uses a stable sector order and retains exact putts beyond the graphic cap", () => {
    const round = { ...sample, holes: [{ ...sample.holes[0], putts: 8 }, ...sample.holes.slice(1)] };
    const sectors = signatureSectors(round);
    expect(sectors).toEqual(signatureSectors(round));
    expect(sectors[0]).toMatchObject({ number: 1, putts: 8, angle: 0 });
    expect(sectors[0].contours).toHaveLength(6);
  });
});
