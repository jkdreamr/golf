import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db, PinDatabase } from "./database";
import { createRound, saveHole } from "./rounds";

describe("round persistence", () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  afterEach(async () => {
    await db.delete();
  });

  it("persists a reusable manual course and preserves false, zero, and unknown values", async () => {
    const created = await createRound({
      courseName: "Pine Ridge",
      location: "Oregon",
      teeName: "Blue",
      holeCount: 9,
      pars: [4, 3, 5, 4, 4, 4, 3, 5, 4],
      yardages: [380, 145, 515, 401, 372, 390, 160, 520, 410]
    });

    const updated = await saveHole(created.id, 0, {
      score: 4,
      putts: 0,
      fairway: "left",
      greenInRegulation: false,
      penalties: 0,
      customValues: { madePutts: false, note: null }
    });

    const storedRound = await db.rounds.get(created.id);
    const course = await db.courses.get(created.courseId as string);
    expect(storedRound?.holes[0]).toMatchObject({
      played: true,
      score: 4,
      putts: 0,
      fairway: "left",
      greenInRegulation: false,
      penalties: 0,
      customValues: { madePutts: false, note: null }
    });
    expect(storedRound?.holes[1].greenInRegulation).toBeNull();
    expect(updated.updatedAt).not.toBe(created.updatedAt);
    expect(course).toMatchObject({ name: "Pine Ridge", location: "Oregon" });
    expect(course?.tees[0]).toMatchObject({ name: "Blue", pars: [4, 3, 5, 4, 4, 4, 3, 5, 4] });
  });

  it("merges only recorded par and yardage values into a saved tee", async () => {
    const input = { courseName: "Pine Ridge", teeName: "Blue", holeCount: 9 } as const;
    const first = await createRound({ ...input, pars: [4, 3], yardages: [380, 145] });
    const second = await createRound({ ...input, pars: [undefined, 4] });
    const course = await db.courses.get(first.courseId!);
    expect(course?.tees[0]).toMatchObject({ pars: [4, 4, null, null, null, null, null, null, null], yardages: [380, 145, null, null, null, null, null, null, null] });
    expect(second.holes[0]).toMatchObject({ par: 4, yardage: 380 });
    expect((await db.rounds.get(first.id))?.holes[1]).toMatchObject({ par: 3, yardage: 145 });
  });

  it("clears only the tee fields explicitly set to unknown", async () => {
    const input = { courseName: "Pine Ridge", teeName: "Blue", holeCount: 9 } as const;
    const first = await createRound({ ...input, pars: [4, 3], yardages: [380, 145] });
    const second = await createRound({ ...input, pars: [null], yardages: [null] });
    const course = await db.courses.get(first.courseId!);
    expect(course?.tees[0].pars.slice(0, 2)).toEqual([null, 3]);
    expect(course?.tees[0].yardages.slice(0, 2)).toEqual([null, 145]);
    expect(second.holes[0]).toMatchObject({ par: null, yardage: null });
    expect(second.holes[1]).toMatchObject({ par: 3, yardage: 145 });
  });

  it("does not autosave scores or counts outside their valid bounds", async () => {
    const round = await createRound({ courseName: "Pine Ridge", holeCount: 9 });
    const first = await saveHole(round.id, 0, { score: 0, putts: -3, penalties: -2 });
    expect(first.holes[0]).toMatchObject({ score: 1, putts: 0, penalties: 0 });
    const second = await saveHole(round.id, 0, { score: 8, putts: 5 });
    expect(second.holes[0]).toMatchObject({ score: 8, putts: 5 });
    const firstDigit = await saveHole(round.id, 0, { score: 1 });
    expect(firstDigit.holes[0]).toMatchObject({ score: 1, putts: 5 });
    const corrected = await saveHole(round.id, 0, { score: 10 });
    expect(corrected.holes[0]).toMatchObject({ score: 10, putts: 5 });
    const blank = await saveHole(round.id, 0, { score: null, putts: null, penalties: null });
    expect(blank.holes[0]).toMatchObject({ score: null, putts: null, penalties: null });
  });

  it("clears an approach miss when a recorded GIR is corrected to yes", async () => {
    const round = await createRound({ courseName: "Pine Ridge", holeCount: 9 });
    const miss = await saveHole(round.id, 0, { greenInRegulation: false, approachMiss: "left" });
    expect(miss.holes[0].approachMiss).toBe("left");
    const hit = await saveHole(round.id, 0, { greenInRegulation: true });
    expect(hit.holes[0]).toMatchObject({ greenInRegulation: true, approachMiss: null });
  });

  it("upgrades legacy rounds and adds the journal table", async () => {
    const name = `pin-migration-${crypto.randomUUID()}`;
    const oldDatabase = new Dexie(name);
    oldDatabase.version(1).stores({
      rounds: "&id, courseId, startedAt, status, classification, updatedAt",
      courses: "&id, normalizedName, updatedAt",
      templates: "&id, name, isSystem, updatedAt",
      routines: "&id, name, category, isSystem, updatedAt",
      practiceSessions: "&id, routineId, startedAt, completedAt, updatedAt",
      settings: "&key"
    });
    await oldDatabase.open();
    await oldDatabase.table("rounds").add({
      id: "legacy-round",
      startedAt: "2024-01-01T12:00:00.000Z",
      status: "in-progress",
      holes: []
    });
    oldDatabase.close();

    const upgraded = new PinDatabase(name);
    await upgraded.open();
    const round = await upgraded.rounds.get("legacy-round");
    expect(round).toMatchObject({ notes: "", tags: [], tournamentMode: false });
    expect(round?.updatedAt).toBe("2024-01-01T12:00:00.000Z");
    expect(await upgraded.journalEntries.count()).toBe(0);
    await upgraded.delete();
  });
});
