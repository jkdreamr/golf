import Dexie, { type Table } from "dexie";
import type {
  AggregateRound,
  Course,
  CourseHoleNote,
  JournalEntry,
  PracticeRoutine,
  PracticeSession,
  Preferences,
  Round,
  Setting,
  StatTemplate
} from "../domain/types";
import { schemaV2, snapshotLegacySession } from "./schema";

export class PinDatabase extends Dexie {
  rounds!: Table<Round, string>;
  aggregateRounds!: Table<AggregateRound, string>;
  courses!: Table<Course, string>;
  courseHoleNotes!: Table<CourseHoleNote, string>;
  templates!: Table<StatTemplate, string>;
  routines!: Table<PracticeRoutine, string>;
  practiceSessions!: Table<PracticeSession, string>;
  journalEntries!: Table<JournalEntry, string>;
  settings!: Table<Setting, string>;
  preferences!: Table<Preferences, Preferences["key"]>;

  constructor(name = "pin-local") {
    super(name);

    this.version(1).stores({
      rounds: "&id, courseId, startedAt, status, classification, updatedAt",
      courses: "&id, normalizedName, updatedAt",
      templates: "&id, name, isSystem, updatedAt",
      routines: "&id, name, category, isSystem, updatedAt",
      practiceSessions: "&id, routineId, startedAt, completedAt, updatedAt",
      settings: "&key"
    });

    this.version(2)
      .stores(schemaV2)
      .upgrade(async (transaction) => {
        await transaction.table("rounds").toCollection().modify((round: Partial<Round>) => {
          round.notes ??= "";
          round.tags ??= [];
          round.tournamentMode ??= false;
          round.templateFields ??= [];
          round.updatedAt ??= round.startedAt ?? new Date(0).toISOString();
        });
      });

    this.version(3).stores({ ...schemaV2, aggregateRounds: schemaV2.rounds, preferences: "&key" }).upgrade(async (transaction) => {
      const routines = new Map<string, PracticeRoutine>((await transaction.table("routines").toArray()).map((routine) => [routine.id, routine]));
      await transaction.table("practiceSessions").toCollection().modify((session: PracticeSession) => {
        Object.assign(session, snapshotLegacySession(session, routines.get(session.routineId ?? "")));
      });
    });
    this.version(4).stores({ courseHoleNotes: "&id, courseId" });
  }
}

export const db = new PinDatabase();
export const demoDb = new PinDatabase("pin-demo");

export async function getStorageEstimate(): Promise<{ usage: number | null; quota: number | null }> {
  if (!navigator.storage?.estimate) return { usage: null, quota: null };
  const estimate = await navigator.storage.estimate();
  return {
    usage: estimate.usage ?? null,
    quota: estimate.quota ?? null
  };
}
