import Dexie, { type Table } from "dexie";
import type {
  Course,
  JournalEntry,
  PracticeRoutine,
  PracticeSession,
  Round,
  Setting,
  StatTemplate
} from "../domain/types";

export class PinDatabase extends Dexie {
  rounds!: Table<Round, string>;
  courses!: Table<Course, string>;
  templates!: Table<StatTemplate, string>;
  routines!: Table<PracticeRoutine, string>;
  practiceSessions!: Table<PracticeSession, string>;
  journalEntries!: Table<JournalEntry, string>;
  settings!: Table<Setting, string>;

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
      .stores({
        rounds: "&id, courseId, startedAt, status, classification, updatedAt",
        courses: "&id, normalizedName, updatedAt",
        templates: "&id, name, isSystem, updatedAt",
        routines: "&id, name, category, isSystem, updatedAt",
        practiceSessions: "&id, routineId, startedAt, completedAt, updatedAt",
        journalEntries: "&id, date, kind, roundId, practiceSessionId, *tags",
        settings: "&key"
      })
      .upgrade(async (transaction) => {
        await transaction.table("rounds").toCollection().modify((round: Partial<Round>) => {
          round.notes ??= "";
          round.tags ??= [];
          round.tournamentMode ??= false;
          round.templateFields ??= [];
          round.updatedAt ??= round.startedAt ?? new Date(0).toISOString();
        });
      });
  }
}

export const db = new PinDatabase();

export async function getStorageEstimate(): Promise<{ usage: number | null; quota: number | null }> {
  if (!navigator.storage?.estimate) return { usage: null, quota: null };
  const estimate = await navigator.storage.estimate();
  return {
    usage: estimate.usage ?? null,
    quota: estimate.quota ?? null
  };
}
