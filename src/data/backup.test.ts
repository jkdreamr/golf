import { afterEach, describe, expect, it } from "vitest";
import type { Round } from "../domain/types";
import { PinDatabase } from "./database";
import { createBackup, restoreBackup } from "./backup";

function makeRound(id: string): Round {
  const now = "2025-01-01T12:00:00.000Z";
  return {
    id,
    courseId: null,
    courseName: "",
    teeId: null,
    teeName: "",
    holeCount: 9,
    startedAt: now,
    completedAt: null,
    status: "in-progress",
    classification: "casual",
    tournamentMode: false,
    templateId: "essential",
    templateName: "Essential",
    templateFields: [],
    holes: Array.from({ length: 9 }, (_, index) => ({
      number: index + 1, played: false, score: null, par: null, yardage: null, putts: null, penalties: null,
      greenInRegulation: null, fairway: null, approachMiss: null, customValues: {}, note: ""
    })),
    notes: "",
    tags: [],
    createdAt: now,
    updatedAt: now
  };
}

describe("versioned local backups", () => {
  const databases: PinDatabase[] = [];

  afterEach(async () => {
    await Promise.all(databases.splice(0).map((database) => database.delete()));
  });

  it("restores a complete backup atomically over existing local records", async () => {
    const source = new PinDatabase(`pin-backup-source-${crypto.randomUUID()}`);
    const destination = new PinDatabase(`pin-backup-destination-${crypto.randomUUID()}`);
    databases.push(source, destination);
    await source.rounds.add(makeRound("source-round"));
    await destination.rounds.add(makeRound("old-round"));

    const backup = await createBackup(source);
    expect(backup.format).toBe("pin-local-backup");
    expect(backup.version).toBe(2);
    await restoreBackup(backup, destination);

    expect(await destination.rounds.toArray()).toEqual([makeRound("source-round")]);
    expect(await destination.courses.count()).toBe(0);
    expect(await destination.journalEntries.count()).toBe(0);
  });

  it("rejects an unsupported backup without changing local data", async () => {
    const destination = new PinDatabase(`pin-backup-invalid-${crypto.randomUUID()}`);
    databases.push(destination);
    await destination.rounds.add(makeRound("kept-round"));

    await expect(restoreBackup({ format: "pin-local-backup", version: 9, data: {} }, destination)).rejects.toThrow(
      "This is not a supported Pin backup."
    );
    expect((await destination.rounds.toArray()).map((round) => round.id)).toEqual(["kept-round"]);
  });

  it("rejects malformed rows before replacing valid records", async () => {
    const destination = new PinDatabase(`pin-backup-malformed-${crypto.randomUUID()}`);
    databases.push(destination);
    const kept = makeRound("kept-round");
    await destination.rounds.add(kept);
    const backup = await createBackup(destination);
    const invalid = { ...backup, data: { ...backup.data, rounds: [{ ...kept, holes: [null] }] } };
    await expect(restoreBackup(invalid, destination)).rejects.toThrow("The backup is missing valid rounds data.");
    const short = { ...backup, data: { ...backup.data, rounds: [{ ...kept, holes: kept.holes.slice(0, 8) }] } };
    await expect(restoreBackup(short, destination)).rejects.toThrow("The backup is missing valid rounds data.");
    const duplicate = { ...backup, data: { ...backup.data, rounds: [{ ...kept, holes: [...kept.holes.slice(0, 8), kept.holes[0]] }] } };
    await expect(restoreBackup(duplicate, destination)).rejects.toThrow("The backup is missing valid rounds data.");
    expect(await destination.rounds.toArray()).toEqual([kept]);
  });
});
