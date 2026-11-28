import type { BackupPayload, Course, JournalEntry, PracticeRoutine, PracticeSession, Round, Setting, StatTemplate } from "../domain/types";
import { db, type PinDatabase } from "./database";

const tables = ["rounds", "courses", "templates", "routines", "practiceSessions", "journalEntries", "settings"] as const;

export async function createBackup(database: PinDatabase = db): Promise<BackupPayload> {
  const [rounds, courses, templates, routines, practiceSessions, journalEntries, settings] = await database.transaction("r", tables.map((table) => database.table(table)), () => Promise.all([
    database.rounds.toArray(),
    database.courses.toArray(),
    database.templates.toArray(),
    database.routines.toArray(),
    database.practiceSessions.toArray(),
    database.journalEntries.toArray(),
    database.settings.toArray()
  ]));

  return {
    format: "pin-local-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: { rounds, courses, templates, routines, practiceSessions, journalEntries, settings }
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function records(value: unknown, match: (record: Record<string, unknown>) => boolean): boolean {
  return isArray(value) && value.every((item) => isRecord(item) && match(item));
}

function validDate(value: unknown): boolean {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

const text = (value: unknown) => typeof value === "string";
const nullableNumber = (value: unknown) => value === null || (typeof value === "number" && Number.isFinite(value));
const nullableBoolean = (value: unknown) => value === null || typeof value === "boolean";
const scalar = (value: unknown) => text(value) || nullableBoolean(value) || nullableNumber(value);
const strings = (value: unknown) => isArray(value) && value.every(text);
const statFields = (value: unknown) => records(value, (field) => text(field.id) && text(field.label) && text(field.unit) && strings(field.choices)
  && ["number", "boolean", "category", "rating", "text"].includes(String(field.kind)) && nullableNumber(field.min) && nullableNumber(field.max));
const holeRecords = (value: unknown) => records(value, (hole) => Number.isInteger(hole.number) && typeof hole.played === "boolean"
  && [hole.score, hole.par, hole.yardage, hole.putts, hole.penalties].every(nullableNumber) && nullableBoolean(hole.greenInRegulation)
  && isRecord(hole.customValues) && Object.values(hole.customValues).every(scalar) && text(hole.note)
  && [null, "hit", "left", "right", "short", "long", "other"].includes(hole.fairway as string | null)
  && [null, "left", "right", "short", "long", "other"].includes(hole.approachMiss as string | null));

const validateRows: Record<typeof tables[number], (row: Record<string, unknown>) => boolean> = {
  rounds: (row) => [row.courseName, row.teeName, row.templateId, row.templateName, row.notes].every(text) && strings(row.tags)
    && validDate(row.startedAt) && (row.completedAt === null || validDate(row.completedAt)) && (row.holeCount === 9 || row.holeCount === 18)
    && ["casual", "competitive", "tournament"].includes(String(row.classification)) && ["in-progress", "complete", "abandoned"].includes(String(row.status))
    && typeof row.tournamentMode === "boolean" && statFields(row.templateFields)
    && isArray(row.holes) && row.holes.length === row.holeCount && holeRecords(row.holes)
    && row.holes.every((hole, index) => isRecord(hole) && hole.number === index + 1),
  courses: (row) => [row.name, row.normalizedName, row.location].every(text) && records(row.tees, (tee) => text(tee.id) && text(tee.name)
    && isArray(tee.pars) && tee.pars.every(nullableNumber) && isArray(tee.yardages) && tee.yardages.every(nullableNumber)),
  templates: (row) => text(row.name) && text(row.description) && typeof row.isSystem === "boolean" && statFields(row.fields),
  routines: (row) => [row.name, row.category, row.description].every(text) && typeof row.isSystem === "boolean"
    && records(row.drills, (drill) => text(drill.id) && text(drill.name) && text(drill.kind) && isRecord(drill.settings)),
  practiceSessions: (row) => text(row.routineName) && text(row.notes) && validDate(row.startedAt) && (row.completedAt === null || validDate(row.completedAt))
    && records(row.attempts, (attempt) => text(attempt.id) && text(attempt.drillId) && nullableBoolean(attempt.made) && nullableNumber(attempt.value)
      && text(attempt.target) && text(attempt.unit) && validDate(attempt.createdAt) && (attempt.measurements === undefined || isRecord(attempt.measurements))),
  journalEntries: (row) => text(row.title) && text(row.body) && text(row.kind) && validDate(row.date) && strings(row.tags),
  settings: (row) => scalar(row.value)
};

export function parseBackup(value: unknown): BackupPayload {
  if (!isRecord(value) || value.format !== "pin-local-backup" || value.version !== 1 || !isRecord(value.data)) {
    throw new Error("This is not a supported Pin backup.");
  }

  for (const table of tables) {
    const keys = new Set<string>();
    const isValid = records(value.data[table], (row) => {
      const key = table === "settings" ? row.key : row.id;
      if (typeof key !== "string" || !key || keys.has(key)) return false;
      keys.add(key);
      return validateRows[table](row);
    });
    if (!isValid) throw new Error(`The backup is missing valid ${table} data.`);
  }

  const data = value.data;
  return {
    format: "pin-local-backup",
    version: 1,
    exportedAt: typeof value.exportedAt === "string" ? value.exportedAt : new Date(0).toISOString(),
    data: {
      rounds: data.rounds as Round[],
      courses: data.courses as Course[],
      templates: data.templates as StatTemplate[],
      routines: data.routines as PracticeRoutine[],
      practiceSessions: data.practiceSessions as PracticeSession[],
      journalEntries: data.journalEntries as JournalEntry[],
      settings: data.settings as Setting[]
    }
  };
}

export async function restoreBackup(value: unknown, database: PinDatabase = db): Promise<void> {
  const backup = parseBackup(value);
  await database.transaction("rw", tables.map((table) => database.table(table)), async () => {
    for (const table of tables) await database.table(table).clear();
    await Promise.all([
      database.rounds.bulkPut(backup.data.rounds),
      database.courses.bulkPut(backup.data.courses),
      database.templates.bulkPut(backup.data.templates),
      database.routines.bulkPut(backup.data.routines),
      database.practiceSessions.bulkPut(backup.data.practiceSessions),
      database.journalEntries.bulkPut(backup.data.journalEntries),
      database.settings.bulkPut(backup.data.settings)
    ]);
  });
}
