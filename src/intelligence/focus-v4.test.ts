import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../data/database";
import { fixtureRound as round, fixtureSession as session, repeat } from "../stats/test-fixtures";
import type { TemplateChangeRequest } from "./adaptive";
import { dismissSuggestion, endOwnFocus, readFocusState, restoreSuggestions, selectFocus, setOwnFocus, setPracticeContext } from "./focus-store";
import { PRIOR_HOLES, recommendFocus } from "./goals";
import { registerRecorderFieldProvider, resolveRecorderFields } from "./recorder-fields";

const now = "2025-03-01T00:00:00Z";

/** Twelve 18-hole rounds: earlier rounds 1 three-putt, last five 3 three-putts; two penalties per round throughout. */
function history() {
  return Array.from({ length: 12 }, (_, i) => {
    const threes = i < 7 ? 1 : 3;
    return round(i + 1, Array.from({ length: 18 }, (_, h) => ({ putts: h < threes ? 3 : 2, penalties: h < 2 ? 1 : 0, score: 5, greenInRegulation: false })));
  });
}

describe("Focus prioritisation", () => {
  it("ranks by strokes at stake against the golfer's better rounds, weighted by confidence and trend", () => {
    const plan = recommendFocus(history(), [], now);
    const [first] = plan.recommendations;
    expect(first.goal.id).toBe("three-putts");
    // Per-round three-putts per 18: seven 1s, five 3s. 25th percentile = 1. Recent (last 5 rounds) = 3.
    expect(first.factors).toMatchObject({ current: 3, reference: 1, referenceSource: "better-rounds", gap: 2, relation: "direct", strokesPer18: 2, trend: "worse" });
    const confidence = 90 / (90 + PRIOR_HOLES);
    expect(first.factors.confidence).toBeCloseTo(confidence, 10);
    expect(first.priority).toBeCloseTo(2 * confidence * 1.2 * 1, 10);
    expect(first.what).toBe("Fewer three-putts");
    expect(first.why).toBe("Gap to your better rounds: 2.0 strokes per 18.");
    expect(first.evidence[0]).toBe("Recent 3.0 per 18 · 90 holes");
    expect(first.evidence[1]).toMatch(/^95% interval: /);
    expect(first.evidence).toContain("Your better rounds 1.0 per 18");
    expect(first.next).toMatchObject({ title: "Practice lag putting", minutes: 30, facility: "putting-green" });
    // Steady penalties have no gap to the better-round reference, so they stay selectable.
    expect(plan.recommendations.map(({ goal }) => goal.id)).not.toContain("penalties");
    expect(plan.selectable.map(({ id }) => id)).toContain("penalties");
  });

  it("uses a golfer's target as the reference and demotes steps that do not fit practice time", () => {
    const withTarget = recommendFocus(history(), [], now, { targets: { "three-putts": 0 } });
    expect(withTarget.recommendations[0].factors).toMatchObject({ reference: 0, referenceSource: "target", strokesPer18: 3 });
    const noGreen = recommendFocus(history(), [], now, { practice: { minutes: 15, facilities: ["range"] } });
    expect(noGreen.recommendations[0].factors.fitsPractice).toBe(false);
    expect(noGreen.recommendations[0].next).toMatchObject({ available: false, facility: "putting-green" });
    expect(noGreen.recommendations[0].goal.practiceRequest.drillKinds).toEqual([]);
    const withGreen = recommendFocus(history(), [], now, { practice: { minutes: 15, facilities: ["putting-green"] } });
    expect(withGreen.recommendations[0].goal.practiceRequest).toMatchObject({ minutes: 15, drillKinds: ["lag-putting", "putting-ladder"] });
    expect(noGreen.recommendations[0].priority).toBeCloseTo(withTarget.recommendations[0].priority * (2 / 3) * 0.6, 10);
  });

  it("does not apply a binomial interval to more than one penalty per hole", () => {
    const rounds = Array.from({ length: 10 }, (_, i) => round(i + 1, repeat(18, { penalties: i < 5 ? 0 : 2 })));
    const recommendation = recommendFocus(rounds, [], now).recommendations.find(({ goal }) => goal.id === "penalties")!;
    expect(recommendation.factors).toMatchObject({ current: 36, reference: 0, gap: 36, interval: null });
    expect(recommendation.evidence[0]).toBe("Recent 36.0 per 18 · 90 holes");
    expect(recommendation.evidence.some((line) => line.includes("interval"))).toBe(false);
  });

  it("uses only eligible rounds of the latest cohort for both the reference and score association", () => {
    const rounds = [
      ...Array.from({ length: 5 }, (_, i) => ({ ...round(i + 1, repeat(9, { penalties: 0, greenInRegulation: true, score: 1 })), holeCount: 9 as const })),
      ...Array.from({ length: 10 }, (_, i) => round(i + 6, Array.from({ length: 18 }, (_, h) => ({
        penalties: 1, greenInRegulation: h < 9, score: h < 9 ? 4 : 5
      })))),
      round(16, repeat(8, { penalties: 0, greenInRegulation: true, score: 1 }), { holeCount: 18 })
    ];
    const plan = recommendFocus(rounds, [], now, { targets: { greens: 0.75 } });
    expect(plan.recommendations.some(({ goal }) => goal.id === "penalties")).toBe(false);
    expect(plan.selectable.find(({ id }) => id === "penalties")?.recent).toMatchObject({ value: 18, n: 90 });
    expect(plan.recommendations.find(({ goal }) => goal.id === "greens")?.factors)
      .toMatchObject({ current: 0.5, referenceSource: "target", gap: 0.25, strokesPer18: 4.5 });
  });

  it("moves dismissed recommendations behind the rest", () => {
    const rounds = history().map((r, i) => ({ ...r, holes: r.holes.map((h, n) => ({ ...h, penalties: n < (i < 7 ? 0 : 2) ? 1 : 0 })) }));
    const plan = recommendFocus(rounds, [], now);
    expect(plan.recommendations.map(({ goal }) => goal.id).slice(0, 2)).toEqual(["three-putts", "penalties"]);
    const dismissed = recommendFocus(rounds, [], now, { dismissed: ["three-putts"] });
    expect(dismissed.recommendations[0].goal.id).toBe("penalties");
  });

  it("labels green and fairway scoring links as associations and needs enough holes for them", () => {
    const rounds = Array.from({ length: 10 }, (_, i) => round(i + 1, Array.from({ length: 18 }, (_, h) => {
      const hit = h < (i < 5 ? 9 : 4);
      return { greenInRegulation: hit, score: hit ? 4 : 5, putts: 2 };
    })));
    const greens = recommendFocus(rounds, [], now).recommendations.find(({ goal }) => goal.id === "greens")!;
    expect(greens.factors.relation).toBe("association");
    // gap = 75th percentile 0.5 − recent 4/18; × 18 opportunities × 1 stroke score difference
    expect(greens.factors.strokesPer18).toBeCloseTo((0.5 - 4 / 18) * 18 * 1, 10);
    expect(greens.why).toContain("An association, not a measured cause.");
  });

  it("makes no recommendation without enough records", () => {
    expect(recommendFocus([round(1, repeat(18, { putts: 3 }))], [], now).recommendations).toEqual([]);
    expect(recommendFocus([], [session(1, "lag-putting", [])], now).recommendations).toEqual([]);
  });
});

describe("Focus store additions", () => {
  beforeEach(() => db.open());
  afterEach(() => db.delete());

  it("reads V3 focus state without the new fields", async () => {
    await db.settings.put({ key: "pin.focus", value: JSON.stringify({ version: 1, active: null, history: [], dismissedSuggestions: ["greens"] }), updatedAt: now });
    expect(await readFocusState()).toMatchObject({ dismissedSuggestions: ["greens"], own: null, practice: { minutes: 30 } });
  });

  it("dismisses, restores, writes an own focus and saves practice time", async () => {
    await dismissSuggestion("three-putts");
    expect((await readFocusState()).dismissedSuggestions).toEqual(["three-putts"]);
    await restoreSuggestions();
    expect((await readFocusState()).dismissedSuggestions).toEqual([]);
    await selectFocus("greens");
    const own = await setOwnFocus("  Commit to every putt  ", "Pick a line");
    expect(own).toMatchObject({ active: null, own: { title: "Commit to every putt", note: "Pick a line" }, history: [{ goalId: "greens", outcome: "changed" }] });
    await expect(setOwnFocus("   ")).rejects.toThrow("Name your focus.");
    expect((await endOwnFocus()).own).toBeNull();
    await setPracticeContext({ minutes: 15, facilities: ["putting-green"] });
    expect((await readFocusState()).practice).toEqual({ minutes: 15, facilities: ["putting-green"] });
    await selectFocus("three-putts");
    expect((await readFocusState()).own).toBeNull();
  });
});

describe("Recorder field registration", () => {
  const approved: TemplateChangeRequest = {
    id: "focus-stat-first-putt-distance", kind: "add-temporary-field", goalId: "three-putts", status: "approved", reason: "",
    field: { id: "first-putt-distance", label: "First putt distance", kind: "number", unit: "ft", min: 0, max: 120, choices: [] },
    createdAt: now, decidedAt: now, retireAfterRounds: 5
  };
  const base = { templateFields: [{ id: "wind", label: "Wind", kind: "category" as const, unit: "", min: null, max: null, choices: ["Calm", "Windy"] }], tournamentMode: false, status: "in-progress" as const };

  it("adds approved Focus measurements after template fields", () => {
    const fields = resolveRecorderFields(base, [approved, { ...approved, id: "x", status: "proposed", field: { ...approved.field, id: "penalty-type" } }]);
    expect(fields.map(({ field, source }) => [field.id, source])).toEqual([["wind", "template"], ["first-putt-distance", "focus"]]);
  });

  it("hides Focus measurements in tournament mode and does not duplicate template fields", () => {
    expect(resolveRecorderFields({ ...base, tournamentMode: true }, [approved]).map(({ field }) => field.id)).toEqual(["wind"]);
    const fields = resolveRecorderFields({ ...base, templateFields: [approved.field] }, [approved]);
    expect(fields).toHaveLength(1);
    expect(fields[0]).toMatchObject({ source: "template" });
  });

  it("lets other features register and unregister providers", () => {
    const off = registerRecorderFieldProvider("test", () => [{ field: { ...approved.field, id: "lie" } }]);
    expect(resolveRecorderFields(base).map(({ field }) => field.id)).toEqual(["wind", "lie"]);
    off();
    expect(resolveRecorderFields(base).map(({ field }) => field.id)).toEqual(["wind"]);
    expect(() => registerRecorderFieldProvider("template", () => [])).toThrow();
  });
});
