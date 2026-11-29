import { afterEach, describe, expect, it } from "vitest";
import type { Round } from "../domain/types";
import { PinDatabase, recordSyncChange } from "./database";
import { createBackup, restoreBackup } from "./backup";

class ExtendedV4Database extends PinDatabase {
  constructor(name: string) {
    super(name);
    this.version(41).stores({ coursePacksMeta: "&id, updatedAt" });
    this.version(42).stores({ shotRecords: "&id, roundId, hole" });
    this.version(43).stores({ clubProfiles: "&id, club" });
    this.version(44).stores({ rehearsalPlans: "&id, courseId" });
    this.version(44).stores({ composite: "[roundId+hole]", nested: "meta.ref" });
  }
}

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

  it("generically backs up and restores extra tables from Dexie versions 41-44 and excludes syncChanges", async () => {
    const source = new ExtendedV4Database(`pin-v4-source-${crypto.randomUUID()}`);
    const destination = new ExtendedV4Database(`pin-v4-dest-${crypto.randomUUID()}`);
    databases.push(source, destination);

    await source.rounds.add(makeRound("v4-round"));
    await source.table("coursePacksMeta").add({ id: "pack-1", updatedAt: "2026-01-01T00:00:00.000Z" });
    await source.table("shotRecords").add({ id: "shot-1", roundId: "v4-round", hole: 1, club: "7i", carry: 162 });
    await source.table("clubProfiles").add({ id: "club-7i", club: "7i", medianCarry: 162 });
    await source.table("rehearsalPlans").add({ id: "reh-1", courseId: "relation-3570691", holes: [1, 2, 3] });
    await recordSyncChange("rounds", "v4-round", "upsert", source);

    await destination.table("shotRecords").add({ id: "stale-shot", roundId: "old", hole: 9 });
    await recordSyncChange("rounds", "old", "delete", destination);

    const backup = await createBackup(source);
    expect(backup.data.coursePacksMeta).toEqual([{ id: "pack-1", updatedAt: "2026-01-01T00:00:00.000Z" }]);
    expect(backup.data.shotRecords).toEqual([{ id: "shot-1", roundId: "v4-round", hole: 1, club: "7i", carry: 162 }]);
    expect(backup.data.clubProfiles).toEqual([{ id: "club-7i", club: "7i", medianCarry: 162 }]);
    expect(backup.data.rehearsalPlans).toEqual([{ id: "reh-1", courseId: "relation-3570691", holes: [1, 2, 3] }]);
    expect(backup.data.syncChanges).toBeUndefined();

    await restoreBackup(backup, destination);
    expect(await destination.table("coursePacksMeta").toArray()).toEqual(backup.data.coursePacksMeta);
    expect(await destination.table("shotRecords").toArray()).toEqual(backup.data.shotRecords);
    expect(await destination.table("clubProfiles").toArray()).toEqual(backup.data.clubProfiles);
    expect(await destination.table("rehearsalPlans").toArray()).toEqual(backup.data.rehearsalPlans);
    expect(await destination.syncChanges.count()).toBe(0);
  });

  it("rejects malformed extra table rows before mutating local data", async () => {
    const destination = new ExtendedV4Database(`pin-v4-invalid-${crypto.randomUUID()}`);
    databases.push(destination);
    await destination.table("shotRecords").add({ id: "kept-shot", roundId: "r1", hole: 1 });
    const backup = await createBackup(destination);
    const dupExtra = {
      ...backup,
      data: {
        ...backup.data,
        shotRecords: [
          { id: "dup", roundId: "r1", hole: 1 },
          { id: "dup", roundId: "r1", hole: 2 }
        ]
      }
    };
    await expect(restoreBackup(dupExtra, destination)).rejects.toThrow("The backup is missing valid shotRecords data.");
    expect(await destination.table("shotRecords").toArray()).toEqual([{ id: "kept-shot", roundId: "r1", hole: 1 }]);
  });

  it("uses the destination primary key for extra rows, including compound and nested paths", async () => {
    const destination = new ExtendedV4Database(`pin-v4-keys-${crypto.randomUUID()}`);
    databases.push(destination);
    const backup = await createBackup(destination);
    const compound = [{ id: "same", roundId: "r", hole: 1 }, { id: "same", roundId: "r", hole: 2 }];
    const nested = [{ id: "same", meta: { ref: 1 } }, { id: "same", meta: { ref: 2 } }];
    await restoreBackup({ ...backup, data: { ...backup.data, composite: compound, nested } }, destination);
    const current = await createBackup(destination);
    expect(current.data.composite).toEqual(compound);
    expect(current.data.nested).toEqual(nested);

    await expect(restoreBackup({ ...current, data: { ...current.data, composite: [compound[0], { ...compound[0], id: "different" }] } }, destination))
      .rejects.toThrow("valid composite data");
    await expect(restoreBackup({ ...current, data: { ...current.data, nested: [nested[0], { meta: { ref: 1 } }] } }, destination))
      .rejects.toThrow("valid nested data");
    await expect(restoreBackup({ ...current, data: { ...current.data, composite: [{ roundId: "r" }] } }, destination))
      .rejects.toThrow("valid composite data");
    expect(await destination.table("composite").toArray()).toEqual(compound);
    expect(await destination.table("nested").toArray()).toEqual(nested);
  });

  it("warns about unavailable backup tables without replacing existing data", async () => {
    const destination = new PinDatabase(`pin-backup-unknown-${crypto.randomUUID()}`);
    databases.push(destination);
    const kept = makeRound("kept");
    await destination.rounds.add(kept);
    const backup = await createBackup(destination);
    await expect(restoreBackup({ ...backup, data: { ...backup.data, rounds: [], futureTable: [{ id: "future" }] } }, destination))
      .rejects.toThrow("this version of Pin cannot restore: futureTable");
    expect(await destination.rounds.toArray()).toEqual([kept]);
  });
});
