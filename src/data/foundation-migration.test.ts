import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import type { AggregateRound, Course, JournalEntry, PracticeRoutine, PracticeSession, Round, Setting, StatTemplate } from "../domain/types";
import { summarizePerformance, getScoreToPar } from "../stats/engine";
import { IntelligenceDb, readConfig } from "../intelligence/ai/storage";
import { createBackup, restoreBackup } from "./backup";
import { db, demoDb, listPendingSyncChanges, markSyncChangesSynced, PinDatabase, recordSyncChange } from "./database";
import { courseNoteId } from "./course-notes";
import { DEMO_JOURNAL, DEMO_PRACTICE, DEMO_ROUNDS, seedDemo } from "./demo";
import { startPractice } from "./practice";
import { schemaV2 } from "./schema";

const timestamp = "2025-01-23T12:00:00.000Z";
const dates = { createdAt: timestamp, updatedAt: timestamp };
const drill = { id: "putt", name: "Three feet", kind: "putting-ladder", target: 3, unit: "ft", notes: "", settings: { reps: 3 } } as const;
const routine: PracticeRoutine = { id: "routine", name: "Updated program", category: "Putting", description: "", drills: [drill, { ...drill, id: "lag", kind: "lag-putting", target: 27 }], isSystem: false, ...dates };
const session: PracticeSession = { id: "session", routineId: routine.id, routineName: "Original name", startedAt: timestamp, completedAt: null, attempts: [], notes: "Keep this note", ...dates };
const round: Round = { ...DEMO_ROUNDS[0], id: "legacy-round", tags: ["competition"] };
const course: Course = { id: "course", name: "Pines", normalizedName: "pines", location: "", tees: [{ id: "tee", name: "White", pars: [null, 4], yardages: [250, null] }], ...dates };
const note: JournalEntry = { id: "note", kind: "lesson", title: "Legacy lesson", body: "Keep the label", date: timestamp, tags: ["old"], roundId: round.id, practiceSessionId: null, ...dates };
const template: StatTemplate = { id: "template", name: "Test", description: "", isSystem: false, fields: [], ...dates };
const setting: Setting = { key: "goal:scoring", value: 0, updatedAt: timestamp };
const data = { rounds: [round], courses: [course], routines: [routine], practiceSessions: [session], journalEntries: [note], templates: [template], settings: [setting] };
const migratedSession = { ...session, routineSnapshot: { ...routine, name: session.routineName }, routineSnapshotSource: "legacy-inferred" };

describe("foundation storage migration", () => {
  const databases: PinDatabase[] = [];
  afterEach(async () => { await Promise.all(databases.splice(0).map((database) => database.delete())); });

  it("upgrades actual schema v2 data without losing any existing fields", async () => {
    const name = "pin-v2-fixture-" + crypto.randomUUID();
    const legacy = new Dexie(name);
    legacy.version(2).stores(schemaV2);
    await legacy.open();
    await Promise.all(Object.entries(data).map(([table, rows]) => legacy.table(table).bulkAdd(rows)));
    legacy.close();
    const next = new PinDatabase(name);
    databases.push(next);
    await next.open();
    expect(next.verno).toBe(45);
    const exported = await createBackup(next);
    expect(exported.data).toEqual({ ...data, practiceSessions: [migratedSession], aggregateRounds: [], preferences: [] });
    await next.routines.update(routine.id, { drills: [] });
    expect((await next.practiceSessions.get(session.id))?.routineSnapshot?.drills).toEqual(routine.drills);
  });

  it("upgrades V3 (Dexie v4 / native IndexedDB v40) data across all 10 tables to v45 without loss", async () => {
    const name = "pin-v40-fixture-" + crypto.randomUUID();
    const v3 = new Dexie(name);
    v3.version(4).stores({
      ...schemaV2,
      aggregateRounds: schemaV2.rounds,
      preferences: "&key",
      courseHoleNotes: "&id, courseId"
    });
    await v3.open();
    const aggregate: AggregateRound = {
      ...round, id: "v3-totals", holes: [], status: "complete", holeCount: 9, aggregate: {
        holesPlayed: 9, strokes: 40, par: 36, putts: 16, penalties: 1, fairways: { hits: 4, recorded: 7 }, greens: { hits: 5, recorded: 9 }
      }
    };
    const pref = { key: "player" as const, recentCourseIds: [course.id], favoriteRoutineIds: [routine.id], filters: { range: "5r" } };
    const holeNote = { id: courseNoteId("relation-3570691", 4), courseId: "relation-3570691", hole: 4, text: "Favor left side off tee" };
    await Promise.all([
      ...Object.entries({ ...data, practiceSessions: [migratedSession] }).map(([table, rows]) => v3.table(table).bulkAdd(rows)),
      v3.table("aggregateRounds").add(aggregate),
      v3.table("preferences").add(pref),
      v3.table("courseHoleNotes").add(holeNote)
    ]);
    expect(v3.verno).toBe(4);
    expect(v3.backendDB().version).toBe(40);
    v3.close();

    const upgraded = new PinDatabase(name);
    databases.push(upgraded);
    await upgraded.open();
    expect(upgraded.verno).toBe(45);
    expect(upgraded.backendDB().version).toBe(450);
    expect(upgraded.tables.map(({ name }) => name)).toEqual(expect.arrayContaining(["coursePacksMeta", "shotRecords", "clubProfiles", "rehearsalPlans", "syncChanges"]));
    expect(await upgraded.rounds.toArray()).toEqual([round]);
    expect(await upgraded.aggregateRounds.toArray()).toEqual([aggregate]);
    expect(await upgraded.courses.toArray()).toEqual([course]);
    expect(await upgraded.courseHoleNotes.toArray()).toEqual([holeNote]);
    expect(await upgraded.templates.toArray()).toEqual([template]);
    expect(await upgraded.routines.toArray()).toEqual([routine]);
    expect(await upgraded.practiceSessions.toArray()).toEqual([migratedSession]);
    expect(await upgraded.journalEntries.toArray()).toEqual([note]);
    expect(await upgraded.settings.toArray()).toEqual([setting]);
    expect(await upgraded.preferences.toArray()).toEqual([pref]);

    const change = await recordSyncChange("rounds", round.id, "upsert", upgraded, timestamp);
    expect(await listPendingSyncChanges(upgraded)).toEqual([change]);
    await markSyncChangesSynced([change.id], timestamp, upgraded);
    expect(await listPendingSyncChanges(upgraded)).toEqual([]);

    const aiName = name + "-intelligence";
    const legacyAi = new Dexie(aiName);
    legacyAi.version(1).stores({ config: "id", credentials: "id", usage: "id", cache: "id,provider,expiresAt" });
    await legacyAi.table("credentials").put({ id: "gemini", key: "retires-with-v3" });
    legacyAi.close();
    const upgradedAi = new IntelligenceDb(aiName);
    try {
      expect(await readConfig(upgradedAi)).toMatchObject({ migratedLegacyKeys: true });
      expect(upgradedAi.tables.map(({ name }) => name)).not.toContain("credentials");
      const backup = await createBackup(upgraded);
      const restored = new PinDatabase(name + "-restored");
      databases.push(restored);
      await restoreBackup(JSON.parse(JSON.stringify(backup)), restored);
      expect((await createBackup(restored)).data).toEqual(backup.data);
      expect(await restored.syncChanges.count()).toBe(0);
      expect(JSON.stringify(backup)).not.toContain("retires-with-v3");
    } finally {
      await upgradedAi.delete();
    }
  });

  it("converts a v1 backup and round-trips v2 aggregate facts and preferences", async () => {
    const next = new PinDatabase("pin-v1-backup-fixture-" + crypto.randomUUID());
    databases.push(next);
    await restoreBackup({ format: "pin-local-backup", version: 1, exportedAt: timestamp, data }, next);
    expect((await createBackup(next)).data).toEqual({ ...data, practiceSessions: [migratedSession], aggregateRounds: [], preferences: [] });
    const aggregate: AggregateRound = {
      ...round, id: "totals", holes: [], status: "complete", holeCount: 9, aggregate: {
        holesPlayed: 9, strokes: 39, par: 36, putts: 0, penalties: null, fairways: { hits: 1, recorded: 3 }, greens: { hits: 0, recorded: 4 }
      }
    };
    await next.aggregateRounds.put(aggregate);
    await next.preferences.put({ key: "player", recentCourseIds: [course.id], favoriteRoutineIds: [routine.id], filters: { range: "5r" } });
    const backup = await createBackup(next);
    await restoreBackup(backup, next);
    expect((await createBackup(next)).data).toEqual(backup.data);
    expect(await next.rounds.get(aggregate.id)).toBeUndefined();
    expect((await next.aggregateRounds.get(aggregate.id))?.holes).toEqual([]);
    expect(getScoreToPar(aggregate)).toBe(3);
    expect(summarizePerformance([aggregate])).toMatchObject({
      holesPlayed: 9, scoring: { total: 39, recorded: 9 }, putts: { total: 0, recorded: 9 },
      penalties: { average: null }, fairways: { hits: 1, recorded: 3 }, greens: { hits: 0, recorded: 4 }, scrambling: { percentage: null }
    });
  });

  it("captures practice focus and two drills independently of later routine edits", async () => {
    databases.push(db);
    await db.routines.put(routine);
    const started = await startPractice(routine, "Pace");
    await db.routines.update(routine.id, { name: "Changed", drills: [] });
    expect(await db.practiceSessions.get(started.id)).toMatchObject({ focus: "Pace", routineSnapshot: routine, routineSnapshotSource: "recorded" });
  });

  it("keeps demo fixtures out of personal backups and personal restores out of demo", async () => {
    databases.push(db, demoDb);
    await db.open();
    await seedDemo();
    expect(await demoDb.rounds.count()).toBe(DEMO_ROUNDS.length);
    const backup = await createBackup();
    expect(backup.data.rounds).toEqual([]);
    expect(backup.data.practiceSessions).toEqual([]);
    expect(backup.data.journalEntries).toEqual([]);
    await restoreBackup(backup);
    expect(await demoDb.rounds.count()).toBe(DEMO_ROUNDS.length);
  });

  it("replaces stale demo data once without changing personal records", async () => {
    databases.push(db, demoDb);
    await Promise.all([db.open(), demoDb.open()]);
    await db.rounds.add(round);
    await demoDb.rounds.add(round);
    await demoDb.practiceSessions.add(session);
    await demoDb.journalEntries.add(note);
    await demoDb.settings.put({ key: "demo-data-version", value: 0, updatedAt: timestamp });

    await seedDemo();
    expect(await demoDb.rounds.get(round.id)).toBeUndefined();
    expect(await demoDb.practiceSessions.get(session.id)).toBeUndefined();
    expect(await demoDb.journalEntries.get(note.id)).toBeUndefined();
    expect(await db.rounds.get(round.id)).toEqual(round);

    await Promise.all([seedDemo(), seedDemo()]);
    expect(await demoDb.rounds.orderBy("startedAt").toArray()).toEqual(DEMO_ROUNDS);
    expect(await demoDb.practiceSessions.orderBy("startedAt").toArray()).toEqual(DEMO_PRACTICE);
    expect(await demoDb.journalEntries.orderBy("date").toArray()).toEqual(DEMO_JOURNAL);
  });
});
