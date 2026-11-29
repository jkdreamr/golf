import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createBackup, restoreBackup } from "../../data/backup";
import { db } from "../../data/database";
import { schemaV2 } from "../../data/schema";
import { createAggregateRound, createRound, saveHole, updateRoundDetails } from "../../data/rounds";
import type { RecordedShot } from "../../domain/types";
import { getScoreToPar, summarizePerformance } from "../../stats/engine";
import { applyPendingWrites, clearPendingCursor, flushPendingWrites, readPendingCursor, readPendingWrites, readPlan, rememberPendingCursor, rememberPendingWrite } from "./round-plan";
import { shotMismatches } from "./shots";

beforeEach(async () => { await db.open(); });
afterEach(async () => { await db.delete(); });

describe("V4 recording", () => {
  it("preserves V3 v40 records and backs up new optional fields after upgrading", async () => {
    const legacy = await createRound({ courseName: "Legacy course", teeName: "Gold", holeCount: 9 });
    const before = await saveHole(legacy.id, 0, { score: 4, putts: 0, greenInRegulation: false });
    await db.delete();
    const v3 = new Dexie(db.name);
    v3.version(4).stores({ ...schemaV2, aggregateRounds: schemaV2.rounds, preferences: "&key", courseHoleNotes: "&id, courseId" });
    await v3.table("rounds").add(before);
    expect(v3.backendDB().version).toBe(40);
    v3.close();
    await db.open();
    expect(db.verno).toBe(45);
    expect(await db.rounds.get(legacy.id)).toEqual(before);
    expect(readPlan(before).cursor).toBe(1);
    const round = await createRound({ courseName: "Another course", holeCount: 18, recordingStyle: "pocket", recordingPlan: { layout: "back", start: 9, cursor: 9 } });
    await db.transaction("rw", db.rounds, async () => {
      await saveHole(round.id, 9, { score: 15, shots: [shot] });
      await updateRoundDetails(round.id, { recordingPlan: { layout: "back", start: 9, cursor: 10 } });
    });
    const backup = await createBackup();
    await restoreBackup(JSON.parse(JSON.stringify(backup)));
    expect(await db.rounds.get(legacy.id)).toEqual(before);
    const stored = (await db.rounds.get(round.id))!;
    expect(stored.holes[9]).toMatchObject({ score: 15, putts: null, shots: [shot] });
    expect(stored.recordingStyle).toBe("pocket");
    expect(readPlan(stored).cursor).toBe(10);
  });

  it("recovers the latest manual cursor before its queued database write commits", async () => {
    const round = await createRound({ courseName: "Partial round", holeCount: 18,
      recordingPlan: { layout: "partial", start: 16, cursor: 16, limit: 3 } });
    const first = rememberPendingCursor(round.id, 17);
    const second = rememberPendingCursor(round.id, 0);
    const latest = rememberPendingCursor(round.id, 17);
    clearPendingCursor(round.id, first);
    clearPendingCursor(round.id, second);
    expect(readPlan(round).cursor).toBe(17);
    expect(readPlan({ ...round, status: "complete" }).cursor).toBe(16);
    await updateRoundDetails(round.id, { recordingPlan: { layout: "partial", start: 16, cursor: 17, limit: 3 } });
    clearPendingCursor(round.id, latest);
    expect(readPendingCursor(round.id)).toBeNull();
    expect(readPlan((await db.rounds.get(round.id))!).cursor).toBe(17);
  });

  it("uses observed totals without adding a hole score, putt, or par", async () => {
    const input = { courseName: "Totals course", startedAt: "2025-01-23T12:00:00.000Z", holeCount: 18 as const,
      strokes: 82, putts: 34, par: null, penalties: 0, classification: "casual" as const };
    const round = await createAggregateRound(input);
    expect(await db.rounds.count()).toBe(0);
    expect((await db.aggregateRounds.get(round.id))?.holes).toEqual([]);
    expect(getScoreToPar(round)).toBeNull();
    expect(summarizePerformance([round])).toMatchObject({
      holesPlayed: 18, scoring: { total: 82, recorded: 18 }, putts: { total: 34, recorded: 18 },
      greens: { recorded: 0 }, fairways: { recorded: 0 }, penalties: { total: 0, recorded: 18 }
    });
    await expect(createAggregateRound({ ...input, putts: 83 })).rejects.toThrow("Check the round totals.");
  });

  it("flags discrepancies without changing observations or treating blanks as zero", () => {
    const hole = { score: 4, putts: 0, penalties: 2, shots: [shot] };
    expect(shotMismatches(hole)).toEqual(["Strokes: hole 4, shots 1.", "Putts: hole 0, shots 1.", "Penalties: hole 2, shots 0."]);
    expect(hole.score).toBe(4);
    expect(shotMismatches({ score: 4, putts: 2, penalties: 1, shots: [{ ...shot, type: "", penalties: null }] })).toEqual([]);
  });

  it("retains a shot-only observation without deriving a hole score or putts", async () => {
    const round = await createRound({ courseName: "Shot-only course", holeCount: 9 });
    const observed = await saveHole(round.id, 0, { shots: [shot] });
    expect(observed.holes[0]).toMatchObject({ played: true, score: null, putts: null, shots: [shot] });
    const removed = await saveHole(round.id, 0, { shots: [] });
    expect(removed.holes[0]).toMatchObject({ played: false, score: null, putts: null });
  });

  it("recovers pending hole score and cursor writes after an interrupted save", async () => {
    const round = await createRound({ courseName: "Interrupt course", holeCount: 9, recordingStyle: "pocket" });
    rememberPendingWrite(round.id, [{ index: 0, patch: { score: 4 } }], 1);
    const recovered = applyPendingWrites(round);
    expect(recovered.holes[0]).toMatchObject({ played: true, score: 4 });
    expect(readPlan(recovered).cursor).toBe(1);
    await flushPendingWrites(round.id);
    expect(readPendingWrites(round.id)).toEqual([]);
    const stored = (await db.rounds.get(round.id))!;
    expect(stored.holes[0]).toMatchObject({ played: true, score: 4 });
    expect(stored.recordingPlan?.cursor).toBe(1);
  });

  it("rejects malformed shot and recording backup payloads without overwriting local records", async () => {
    const round = await createRound({ courseName: "Safe course", holeCount: 9 });
    await saveHole(round.id, 0, { score: 4, shots: [shot] });
    const backup = await createBackup();
    const malformedShots = JSON.parse(JSON.stringify(backup));
    malformedShots.data.rounds[0].holes[0].shots = [null];
    await expect(restoreBackup(malformedShots)).rejects.toThrow("The backup is missing valid rounds data.");
    const badStyle = JSON.parse(JSON.stringify(backup));
    badStyle.data.rounds[0].recordingStyle = "bogus";
    await expect(restoreBackup(badStyle)).rejects.toThrow("The backup is missing valid rounds data.");
    const badPlan = JSON.parse(JSON.stringify(backup));
    badPlan.data.rounds[0].recordingPlan = { layout: "full", start: 0, cursor: 17 };
    await expect(restoreBackup(badPlan)).rejects.toThrow("The backup is missing valid rounds data.");
    expect((await db.rounds.get(round.id))?.holes[0].shots).toEqual([shot]);
    expect(shotMismatches({ score: 4, putts: 1, penalties: 0, shots: [null as unknown as RecordedShot] })).toEqual([]);
  });
});

const shot: RecordedShot = { id: "p1", club: "Putter", type: "Putt", startYards: 4, finishYards: 0,
  startLie: "Green", finishLie: "Holed", penalties: 0, note: "Recorded after play" };
