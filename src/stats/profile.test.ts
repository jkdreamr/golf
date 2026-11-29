import { describe, expect, it } from "vitest";
import { fitShrunkIsotonic, pava, validateModel, type BucketSpec, type Sample } from "./models";
import { clubProfiles, performanceProfile, PUTT_BUCKETS, wedgeCalibration } from "./profile";
import { fixtureRound as round, fixtureSession as session, repeat } from "./test-fixtures";
import { meanDifference, meanEstimate, rateDifference, wilson } from "./uncertainty";

const close = (value: number | null | undefined, expected: number, digits = 3) => expect(value).toBeCloseTo(expected, digits);

describe("interval fixtures", () => {
  it("matches published Wilson intervals", () => {
    const a = wilson(8, 10)!;
    close(a.low, 0.4902); close(a.high, 0.9433);
    const b = wilson(0, 10)!;
    expect(b.low).toBe(0); close(b.high, 0.2775);
    expect(wilson(0, 0)).toBeNull();
  });

  it("matches Newcombe's worked example for a difference of proportions", () => {
    const { difference, interval } = rateDifference(56, 70, 48, 80);
    close(difference, 0.2);
    close(interval!.low, 0.0524); close(interval!.high, 0.3339);
  });

  it("computes a Student t interval for a small mean", () => {
    const estimate = meanEstimate([1, 2, 3, 4, 5], 5);
    expect(estimate).toMatchObject({ n: 5, mean: 3, sample: "usable" });
    close(estimate.sd, 1.5811);
    close(estimate.interval!.low, 1.0368); close(estimate.interval!.high, 4.9632);
    expect(meanEstimate([4], 5)).toMatchObject({ mean: 4, interval: null, sample: "early" });
    expect(meanEstimate([], 5)).toMatchObject({ mean: null, sample: "none" });
  });

  it("computes a Welch difference of means", () => {
    const { difference, interval } = meanDifference([2, 4, 6], [1, 2, 3]);
    expect(difference).toBe(2);
    // se = sqrt(4/3 + 1/3) = 1.291; df = 2.94 → floor 2 → t = 4.303
    close(interval!.low, 2 - 4.303 * Math.sqrt(5 / 3)); close(interval!.high, 2 + 4.303 * Math.sqrt(5 / 3));
  });
});

describe("guarded models", () => {
  it("pools adjacent violators with weights", () => {
    expect(pava([1, 3, 2, 4], [1, 1, 1, 1], "increasing")).toEqual([1, 2.5, 2.5, 4]);
    expect(pava([1, 3, 2, 4], [1, 3, 1, 1], "increasing")).toEqual([1, 2.75, 2.75, 4]);
    const down = pava([0.9, 0.5, 0.6, 0.2], [1, 1, 1, 1], "decreasing");
    expect(down.map((v) => Number(v.toFixed(3)))).toEqual([0.9, 0.55, 0.55, 0.2]);
  });

  it("shrinks bucket means toward the pooled mean before enforcing order", () => {
    const buckets: BucketSpec[] = [{ label: "a", min: 0, max: 1 }, { label: "b", min: 1, max: 2 }];
    const samples: Sample[] = [{ x: 0.5, y: 1, group: "r1" }, { x: 0.5, y: 1, group: "r1" }, { x: 1.5, y: 3, group: "r2" }, { x: 1.5, y: 3, group: "r2" }];
    const fit = fitShrunkIsotonic(samples, buckets, "increasing", 2)!;
    // pooled 2; a = (2 + 2·2)/(2 + 2) = 1.5; b = (6 + 4)/4 = 2.5
    expect(fit.buckets.map(({ fitted }) => fitted)).toEqual([1.5, 2.5]);
    expect(fit.predict(9)).toBe(2);
  });

  it("refuses to model small samples", () => {
    const samples: Sample[] = Array.from({ length: 20 }, (_, i) => ({ x: i, y: 2, group: `r${i % 4}` }));
    expect(validateModel(samples, PUTT_BUCKETS, "increasing", { loss: "mean absolute error" })).toMatchObject({ model: null, validation: { status: "insufficient", reason: "20 of 40 outcomes needed" } });
  });

  it("validates a real distance relationship out of sample", () => {
    const samples: Sample[] = [];
    for (let r = 0; r < 8; r++) for (const [x, y] of [[2, 1], [2, 1], [5, 1], [8, 2], [8, 1], [12, 2], [25, 2], [25, 2], [40, 3], [40, 2]]) samples.push({ x, y, group: `r${r}` });
    const { model, validation } = validateModel(samples, PUTT_BUCKETS, "increasing", { loss: "mean absolute error" });
    expect(validation).toMatchObject({ status: "validated", folds: 5, n: 80, groups: 8 });
    close(validation.modelLoss, 0.2877); close(validation.baselineLoss, 0.56);
    expect(model!.buckets.map(({ fitted }) => Number(fitted.toFixed(2)))).toEqual([1.14, 1.23, 1.54, 1.9, 1.9, 1.94, 2.34]);
    const make = validateModel(samples.map((s) => ({ ...s, y: s.y === 1 ? 1 : 0 })), PUTT_BUCKETS, "decreasing", { loss: "Brier score" }).validation;
    expect(make.status).toBe("validated");
    close(make.modelLoss, 0.0661); close(make.baselineLoss, 0.24);
    expect(model!.predict(2)).toBeLessThan(model!.predict(40));
  });

  it("withholds a model that does not beat the overall average", () => {
    const samples: Sample[] = [];
    for (let r = 0; r < 8; r++) for (let i = 0; i < 10; i++) samples.push({ x: [2, 8, 25][i % 3], y: (r + i) % 2 ? 2 : 1, group: `r${r}` });
    const result = validateModel(samples, PUTT_BUCKETS, "increasing", { loss: "mean absolute error" });
    expect(result.validation).toMatchObject({ status: "not-better", baselineLoss: 0.5 });
    close(result.validation.modelLoss, 0.5004);
    expect(result.model).toBeNull();
  });
});

describe("progressive profile", () => {
  it("reports score-only golfers without inventing other stats", () => {
    const profile = performanceProfile([round(1, repeat(18, { score: 5 })), round(2, repeat(9, { score: 4 }))]);
    expect(profile.tier).toBe("score-only");
    expect(profile.scoring.per18).toMatchObject({ n: 2, mean: 9, sample: "early" });
    expect(profile.putting.threePutts).toMatchObject({ n: 0, rate: null, sample: "none" });
    expect(profile.driving.fairways.rate).toBeNull();
  });

  it("uses aggregate totals at round level only", () => {
    const profile = performanceProfile([round(1, [], { holeCount: 9, aggregate: { holesPlayed: 9, strokes: 40, par: 36, putts: 15, penalties: null, greens: { hits: 4, recorded: 9 } } })]);
    expect(profile.tier).toBe("standard");
    expect(profile.scoring.per18.mean).toBe(8);
    expect(profile.putting.per18.mean).toBe(30);
    expect(profile.approach.greens).toMatchObject({ hits: 4, n: 4 + 5 });
    expect(profile.putting.threePutts.n).toBe(0);
  });

  it("computes standard-stat driving, approach, short game and putting from eligible holes", () => {
    const holes = [
      { par: 4, score: 4, fairway: "hit", greenInRegulation: true, putts: 2, penalties: 0 },
      { par: 4, score: 5, fairway: "left", greenInRegulation: false, approachMiss: "short", putts: 2, penalties: 1 },
      { par: 3, score: 3, fairway: "left", greenInRegulation: false, approachMiss: "short", putts: 1, penalties: 0 },
      { par: 5, score: 7, fairway: null, greenInRegulation: true, putts: 3, penalties: null },
      ...repeat(5, { par: 4, score: 4, fairway: null, greenInRegulation: null, putts: null })
    ] as const;
    const profile = performanceProfile([round(1, holes.map((h) => ({ ...h })))]);
    expect(profile.tier).toBe("standard");
    expect(profile.driving.fairways).toMatchObject({ hits: 1, n: 2, rate: 0.5 });
    expect(profile.driving.penaltiesPer18).toMatchObject({ n: 3, mean: 6 });
    expect(profile.approach.greens).toMatchObject({ hits: 2, n: 4 });
    expect(profile.shortGame.scrambling).toMatchObject({ hits: 1, n: 2, rate: 0.5 });
    expect(profile.shortGame.byMiss.find(({ label }) => label === "short")!.value).toMatchObject({ hits: 1, n: 2 });
    expect(profile.putting.threePutts).toMatchObject({ hits: 1, n: 4, rate: 0.25 });
    expect(profile.putting.perGreenHit).toMatchObject({ n: 2, mean: 2.5 });
    expect(profile.putting.per18.n).toBe(0);
    expect(profile.scoring.byPar.map(({ value }) => value.mean)).toEqual([0, 1 / 7, 2]);
  });

  it("splits detailed approach and putting data by recorded distance and lie", () => {
    const holes = [
      { greenInRegulation: true, score: 4, putts: 2, customValues: { "approach-distance": 140, "approach-lie": "Fairway", "first-putt-distance": 4 } },
      { greenInRegulation: false, score: 5, putts: 1, customValues: { "approach-distance": 145, "approach-lie": "Rough", "first-putt-distance": 3 } },
      { greenInRegulation: true, score: 3, putts: 1, customValues: { "approach-distance": 90, "approach-lie": "Fairway", "first-putt-distance": 12 } },
      { greenInRegulation: false, score: 4, putts: 2, customValues: { "approach-lie": "Rough" } },
      ...repeat(5, {})
    ];
    const profile = performanceProfile([round(1, holes)]);
    expect(profile.tier).toBe("detailed");
    expect(profile.approach.distanceCoverage).toEqual({ recorded: 3, eligible: 9 });
    expect(profile.approach.byDistance.find(({ label }) => label === "126–150 yd")).toMatchObject({ greens: { hits: 1, n: 2 }, scoreToPar: { n: 2, mean: 0.5 } });
    expect(profile.approach.byLie.map(({ label, greens }) => [label, greens.hits, greens.n])).toEqual([["Fairway", 2, 2], ["Rough", 0, 2]]);
    expect(profile.putting.makeByDistance[0].value).toMatchObject({ hits: 1, n: 1 });
    expect(profile.putting.makeByDistance[1].value).toMatchObject({ hits: 0, n: 1 });
    expect(profile.putting.expectedByDistance[3].value).toMatchObject({ n: 1, mean: 1 });
    expect(profile.putting.expectedModel.validation.status).toBe("insufficient");
  });

  it("labels competitive and casual differences as a personal comparison", () => {
    const casual = [1, 2, 3].map((d) => round(d, repeat(18, { score: 5, putts: 2 })));
    const competitive = [4, 5, 6].map((d, i) => round(d, repeat(18, { score: i === 1 ? 6 : 5, putts: 2 }), { classification: d === 6 ? "tournament" : "competitive" }));
    const { competitive: comparison } = performanceProfile([...casual, ...competitive]);
    expect(comparison).toMatchObject({ label: "Personal comparison", comparable: true, casual: { rounds: 3 }, competitive: { rounds: 3 } });
    close(comparison.scoreDifference.difference, 6);
    expect(comparison.puttsDifference.difference).toBe(0);
  });
});

describe("club profiles and wedge calibration", () => {
  it("reports total and carry independently and never assumes rollout", () => {
    const measured = [110, 120, 130, 140, 150].map((total) => ({ unit: "yd", measurements: { club: "Driver", carry: total - 20, total } }));
    const [driver, iron] = clubProfiles([session(1, "club-gapping", [
      ...measured,
      { unit: "yd", measurements: { club: "Driver", carry: 110 } },
      { unit: "yd", measurements: { club: "Iron", carry: 100 } },
      { unit: "ft", measurements: { club: "Driver", carry: 300, total: 360 } }
    ])]);
    expect(driver).toMatchObject({ n: 6, mean: 110, totalDistance: { unit: "yd", n: 5, mean: 130, median: 130, p10: 114, p90: 146, iqr: 20, range: { min: 110, max: 150 } } });
    expect(iron.totalDistance).toBeNull();
  });
  it("reports bias, mean absolute error and share within five yards per target", () => {
    const carries = [52, 48, 56, 50, 44].map((carry) => ({ unit: "yd", value: carry, measurements: { carry, target: 50, swing: "Half" } }));
    const [calibration] = wedgeCalibration([session(1, "wedge-matrix", carries)]);
    expect(calibration).toMatchObject({ targetYards: 50, swing: "Half", bias: { n: 5, mean: 0 }, meanAbsoluteError: 3.2, withinFive: { hits: 3, n: 5 } });
    close(calibration.bias.sd, Math.sqrt(80 / 4));
  });
});
