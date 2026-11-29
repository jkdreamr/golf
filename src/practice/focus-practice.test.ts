import { afterEach, describe, expect, it } from "vitest";
import { db } from "../data/database";
import { addPracticeAttempt, finishPractice, savePracticeSetup, startPractice } from "../data/practice";
import { startFocusPractice, type FocusPracticeRequest } from "../intelligence/practice-bridge";
import { buildBenchmark } from "./compiler";

describe("starting practice from Focus", () => {
  afterEach(() => db.delete());

  it("treats carry measurement as present-day equipment, not a property of past sessions", async () => {
    const clubs = ["Driver", "5i"];
    const routine = buildBenchmark("club-gapping", "Indoor · Mat", new Date(), clubs, "Past simulator session")!;
    const past = await startPractice(routine);
    await addPracticeAttempt(past.id, { drillId: routine.drills[0].id, value: 190, unit: "yd", target: "Driver",
      made: null, score: null, note: "", measurements: { club: "Driver", carry: 190 } });
    await finishPractice(past.id);

    const request: FocusPracticeRequest = { goalId: "fairways", focusTitle: "Hit more fairways", minutes: 30, drillKinds: ["club-gapping"] };
    const setup = { minutes: 10, facility: "range" as const, clubs, measureCarry: false };
    await savePracticeSetup(setup);
    const fallback = await db.practiceSessions.get(await startFocusPractice(request));
    expect(fallback).toMatchObject({ focus: null, routineSnapshot: { drills: [{ kind: "approach-random" }] } });

    await savePracticeSetup({ ...setup, measureCarry: true });
    const focused = await db.practiceSessions.get(await startFocusPractice(request));
    expect(focused).toMatchObject({ focus: request.focusTitle, routineSnapshot: {
      drills: [{ kind: "club-gapping", settings: { clubs: "Driver,5i" } }]
    } });
  });
});
