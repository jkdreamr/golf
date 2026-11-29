import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../data/database";
import { DEFAULT_ROUTINES } from "../data/templates";
import type { HoleRecord, Round } from "../domain/types";
import {
  activeTemporaryFields, approveScorecardRequest, declineScorecardRequest, reactivateScorecardRequest, readScorecardRequests, retireScorecardRequest,
  saveScorecardRequest, shouldRetire, suggestScorecardField
} from "./adaptive";
import { ASK_QUESTIONS, buildAskContext, formatAskPrompt, isTournamentRecording, type AskQuestionId } from "./ask-pin";
import { changeFocus, completeFocus, customizeFocus, dismissFocus, readFocusState, selectFocus, type FocusState } from "./focus-store";
import { DEFAULT_PRACTICE_CONTEXT, evaluateGoal, recommendFocus } from "./goals";
import { compileFocusPractice, registerPracticeCompiler, startFocusPractice, type FocusPracticeRequest } from "./practice-bridge";

const when = "2025-01-20T00:00:00.000Z";

function round(day: number, patch: Partial<Round> = {}, hole: Partial<HoleRecord> = {}): Round {
  const date = new Date(Date.UTC(2025, 0, day)).toISOString();
  return {
    id: `PRIVATE-ROUND-${day}`, courseId: "PRIVATE-COURSE-ID", courseName: "Private Club", teeId: null, teeName: "",
    holeCount: 18, startedAt: date, completedAt: date, status: "complete", classification: "casual", tournamentMode: false,
    templateId: "essential", templateName: "Essential", templateFields: [], notes: "SECRET-ROUND-NOTES", tags: ["PRIVATE-TAG"],
    createdAt: date, updatedAt: date, ...patch,
    holes: Array.from({ length: patch.holeCount ?? 18 }, (_, index) => ({
      number: index + 1, par: 4, yardage: null, played: true, score: 4, putts: 3, fairway: null,
      greenInRegulation: false, approachMiss: null, penalties: 0, customValues: {}, note: "SECRET-HOLE-NOTE", ...hole
    }))
  };
}

const practiceRequest: FocusPracticeRequest = {
  goalId: "three-putts", focusTitle: "Fewer three-putts", minutes: 30, drillKinds: ["lag-putting", "putting-ladder"]
};

describe("Focus persistence", () => {
  beforeEach(() => db.open());
  afterEach(async () => { vi.restoreAllMocks(); await db.delete(); });

  it("leaves unrelated settings alone when the saved Focus JSON is corrupt", async () => {
    await db.settings.bulkPut([
      { key: "pin.focus", value: "broken {", updatedAt: when },
      { key: "unrelated", value: 123, updatedAt: when }
    ]);
    expect(await readFocusState()).toEqual({ version: 1, active: null, history: [], dismissedSuggestions: [], own: null, practice: DEFAULT_PRACTICE_CONTEXT });
    await selectFocus("three-putts", 0);
    expect(await db.settings.get("unrelated")).toMatchObject({ value: 123 });
    const saved = await db.settings.get("pin.focus");
    expect(typeof saved?.value).toBe("string");
    expect(await readFocusState()).toMatchObject({ active: { goalId: "three-putts", target: 0, note: "" } });
  });

  it("journals real baseline numbers and records each lifecycle outcome in order", async () => {
    await db.rounds.bulkAdd(Array.from({ length: 6 }, (_, index) => round(index + 1, {}, { putts: index ? 3 : 0 })));
    await selectFocus("three-putts");
    await selectFocus("three-putts");
    await customizeFocus({ target: 1, note: "Remember pace" });
    await expect(customizeFocus({ target: -1 })).rejects.toThrow("Enter a valid focus target.");
    const changed = await changeFocus("greens");
    expect(changed.history).toMatchObject([{ goalId: "three-putts", target: 1, outcome: "changed" }]);
    expect(changed.active).toMatchObject({ goalId: "greens", target: null, note: "" });
    const dismissed = await dismissFocus();
    expect(dismissed).toMatchObject({ active: null, dismissedSuggestions: ["greens"] });
    await selectFocus("three-putts", 2);
    const completed = await completeFocus();
    expect(completed.history.map(({ outcome }) => outcome)).toEqual(["changed", "dismissed", "completed"]);
    expect(completed.active).toBeNull();
    const entries = await db.journalEntries.toArray();
    expect(entries).toHaveLength(4);
    expect(entries).toContainEqual(expect.objectContaining({
      kind: "goal", title: "Focus: Fewer three-putts", tags: ["focus", "three-putts"],
      body: expect.stringContaining("Baseline: 0 three-putts per 18 holes (18/18 outcomes).")
    }));
    expect(entries.find((entry) => entry.body.startsWith("Completed"))?.body).toContain("Target: 2 three-putts per 18 holes.");
  });

  it("rolls back the journal entry if writing the matching Focus selection fails", async () => {
    vi.spyOn(db.settings, "put").mockRejectedValueOnce(new Error("Write failed"));
    await expect(selectFocus("greens")).rejects.toThrow("Write failed");
    expect((await readFocusState()).active).toBeNull();
    expect(await db.journalEntries.count()).toBe(0);
    await completeFocus();
    await dismissFocus();
    expect(await db.journalEntries.count()).toBe(0);
  });
});

describe("Focus practice bridge", () => {
  beforeEach(() => db.open());
  afterEach(() => db.delete());

  it("compiles the requested system drills into a detached, deterministic routine", async () => {
    const date = new Date(when);
    const routine = await compileFocusPractice(practiceRequest, date);
    expect(routine).toEqual(await compileFocusPractice(practiceRequest, date));
    expect(routine).toMatchObject({ id: "focus-three-putts-2025-01-20", name: "Fewer three-putts practice", isSystem: false });
    expect(routine.drills.map(({ kind }) => kind)).toEqual(practiceRequest.drillKinds);
    routine.drills[0].settings.reps = 999;
    expect(DEFAULT_ROUTINES.find(({ id }) => id === "routine-lag-putting")?.drills[0].settings.reps).toBe(5);
    await expect(compileFocusPractice({ ...practiceRequest, drillKinds: [] }, date)).rejects.toThrow("No matching practice drills");
  });

  it("uses the registered compiler and starts a session without writing a library routine", async () => {
    const routine = await compileFocusPractice(practiceRequest, new Date(when));
    const compiler = vi.fn(async () => ({ ...routine, name: "Compiled practice" }));
    const unregister = registerPracticeCompiler(compiler);
    try {
      const id = await startFocusPractice(practiceRequest);
      expect(compiler).toHaveBeenCalledWith(practiceRequest);
      expect(await db.practiceSessions.get(id)).toMatchObject({
        id, routineSnapshot: { name: "Compiled practice" }, routineSnapshotSource: "recorded", focus: practiceRequest.focusTitle
      });
      expect(await db.routines.count()).toBe(0);
    } finally {
      unregister();
    }
  });

  it("hands the selected time to the compiler for an active goal with the required facility", async () => {
    const practice = { ...DEFAULT_PRACTICE_CONTEXT, minutes: 15 };
    const goal = recommendFocus([], [], when, { practice }).selectable.find(({ id }) => id === "three-putts")!;
    const routine = await compileFocusPractice(practiceRequest, new Date(when));
    const compiler = vi.fn(() => routine);
    const unregister = registerPracticeCompiler(compiler);
    try {
      await startFocusPractice({ ...goal.practiceRequest, focusTitle: goal.title });
      expect(compiler).toHaveBeenCalledWith(expect.objectContaining({ minutes: 15 }));
    } finally {
      unregister();
    }
  });
});

describe("Adaptive Scorecard approvals", () => {
  beforeEach(() => db.open());
  afterEach(() => db.delete());

  it("only proposes with recurring recorded evidence and no existing measurement", () => {
    const rounds = [round(1)];
    const goal = evaluateGoal("three-putts", rounds, [], when);
    expect(suggestScorecardField(goal, [], [])).toBeNull();
    expect(suggestScorecardField(goal, [round(1, {}, { customValues: { "first-putt-distance": 0 } })], [])).toBeNull();
    const request = suggestScorecardField(goal, rounds, [], new Date(when));
    expect(request).toMatchObject({ status: "proposed", decidedAt: null,
      field: { id: "first-putt-distance", label: "First putt distance", kind: "number", unit: "ft", min: 0, max: 120, choices: [] }
    });
    const penaltyRounds = [round(1, {}, { penalties: 1 })];
    expect(suggestScorecardField(evaluateGoal("penalties", penaltyRounds, [], when), penaltyRounds, [])?.field)
      .toMatchObject({ id: "penalty-type", kind: "category" });
  });

  it("exposes the field only after approval or reactivation and keeps recorded history", async () => {
    const rounds = [round(1)];
    const proposal = suggestScorecardField(evaluateGoal("three-putts", rounds, [], when), rounds, [])!;
    expect(await saveScorecardRequest(proposal)).toEqual(proposal);
    expect(await saveScorecardRequest(proposal)).toBeNull();
    expect(await activeTemporaryFields()).toEqual([]);
    const approved = (await approveScorecardRequest(proposal.id))!;
    expect(await activeTemporaryFields()).toEqual([proposal.field]);
    const approvalDate = Date.parse(approved.decidedAt!);
    const completed = Array.from({ length: approved.retireAfterRounds }, (_, index) =>
      round(index + 1, { completedAt: new Date(approvalDate + index + 1).toISOString() }));
    expect(shouldRetire(approved, [...completed.slice(1), { ...completed[0], status: "abandoned" }])).toBe(false);
    expect(shouldRetire(approved, completed)).toBe(true);
    expect(await activeTemporaryFields()).toEqual([proposal.field]);
    const recorded = round(8, {}, { customValues: { [proposal.field.id]: 18 } });
    await db.rounds.put(recorded);
    expect(await retireScorecardRequest(proposal.id)).toMatchObject({ kind: "retire-field", status: "retired" });
    expect(await activeTemporaryFields()).toEqual([]);
    expect(await reactivateScorecardRequest(proposal.id)).toMatchObject({ id: proposal.id, field: proposal.field, status: "approved" });
    expect(await activeTemporaryFields()).toEqual([proposal.field]);
    expect(await db.rounds.get(recorded.id)).toEqual(recorded);
  });

  it("does not re-propose a declined request or let it be approved later", async () => {
    const rounds = [round(1)];
    const goal = evaluateGoal("three-putts", rounds, [], when);
    const proposal = suggestScorecardField(goal, rounds, [])!;
    await saveScorecardRequest(proposal);
    expect(await declineScorecardRequest(proposal.id)).toMatchObject({ status: "declined" });
    expect(await approveScorecardRequest(proposal.id)).toBeNull();
    expect(suggestScorecardField(goal, rounds, await readScorecardRequests())).toBeNull();
    expect(await activeTemporaryFields()).toEqual([]);
  });
});

describe("Ask Pin export", () => {
  it("exports only compact, question-specific aggregates and never personal text or IDs", () => {
    const rounds = Array.from({ length: 15 }, (_, index) => round(index + 1));
    const focus: FocusState = {
      version: 1, active: { goalId: "three-putts", startedAt: when, target: 0, note: "SECRET-FOCUS-NOTE" }, history: [], dismissedSuggestions: []
    };
    for (const key of Object.keys(ASK_QUESTIONS) as AskQuestionId[]) {
      const ctx = buildAskContext(key, rounds, [], focus, when);
      const prompt = formatAskPrompt(ctx);
      expect(ctx.question).toBe(ASK_QUESTIONS[key]);
      expect(new TextEncoder().encode(prompt).byteLength).toBeLessThan(3000);
      expect(prompt).not.toMatch(/SECRET|PRIVATE|Private Club|"(?:courseId|roundId|sessionId|evidence)":/);
    }
    expect(buildAskContext("break-80", rounds, [], focus, when).results.slice(0, 2)).toMatchObject([
      { value: 72, n: 15, eligible: 15 }, { value: 1, n: 15, eligible: 15 }
    ]);
    expect(buildAskContext("practice-30", rounds, [], focus, when).focus).toMatchObject({ title: "Fewer three-putts", target: 0 });
  });

  it("does not treat missing shots or a partial 18 as a recorded score", () => {
    const ctx = buildAskContext("break-80", [
      round(1, {}, { played: false }), round(2, { holeCount: 9 }), round(3, {}, { score: null })
    ], [], null, when);
    expect(ctx.results[0]).toMatchObject({ value: null, n: 0, eligible: 1 });
    expect(ctx.limits.join(" ")).toContain("Partial and 9-hole scores");
    expect(buildAskContext("practice-30", [], [], null, when).results).toEqual([]);
    expect(buildAskContext("track", [round(1, {}, { putts: 0 })], [], null, when).results[0])
      .toMatchObject({ metric: "First putt distance coverage", value: null, n: 0, eligible: 0 });
  });

  it("blocks either form of tournament recording, but not completed tournaments", () => {
    const mode = round(1, { status: "in-progress", tournamentMode: true });
    const tournament = round(2, { status: "in-progress", classification: "tournament" });
    expect(isTournamentRecording([mode])).toBe(true);
    expect(isTournamentRecording([tournament])).toBe(true);
    expect(isTournamentRecording([{ ...tournament, status: "complete" }])).toBe(false);
    expect(isTournamentRecording([round(3, { status: "in-progress" })])).toBe(false);
    expect(() => buildAskContext("track", [mode], [], null, when)).toThrow("unavailable during tournament recording");
  });
});
