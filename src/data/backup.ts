import Dexie, { type Table } from "dexie";
import type { AggregateRound, BackupPayload, Course, CourseHoleNote, JournalEntry, PracticeRoutine, PracticeSession, Preferences, Round, Setting, StatTemplate } from "../domain/types";
import { db, type PinDatabase } from "./database";
import { courseNoteId, maxCourseNote } from "./course-notes";
import { snapshotLegacySession } from "./schema";

const legacyTables = ["rounds", "courses", "templates", "routines", "practiceSessions", "journalEntries", "settings"] as const;
const tables = [...legacyTables, "aggregateRounds", "preferences"] as const;
const coreTableSet = new Set<string>(tables);
const knownTableSet = new Set<string>([...tables, "courseHoleNotes"]);
const internalTables = new Set<string>(["syncChanges"]);
const forbiddenTableKeys = new Set<string>(["__proto__", "constructor", "prototype"]);

function exportableTableNames(database: PinDatabase): string[] {
  return database.tables.map((table) => table.name).filter((name) => !internalTables.has(name));
}

export async function createBackup(database: PinDatabase = db): Promise<BackupPayload> {
  const tableNames = exportableTableNames(database);
  const rowsByTable = await database.transaction("r", tableNames.map((name) => database.table(name)), async () => {
    const entries = await Promise.all(tableNames.map(async (name) => [name, await database.table(name).toArray()] as const));
    return Object.fromEntries(entries);
  });

  const extraTables: Record<string, unknown[]> = {};
  for (const name of tableNames) {
    if (knownTableSet.has(name)) continue;
    const rows = rowsByTable[name] as unknown[];
    if (rows.length > 0) extraTables[name] = rows;
  }

  const courseHoleNotes = (rowsByTable.courseHoleNotes ?? []) as CourseHoleNote[];
  return {
    format: "pin-local-backup",
    version: 2,
    exportedAt: new Date().toISOString(),
    data: {
      rounds: (rowsByTable.rounds ?? []) as Round[],
      aggregateRounds: (rowsByTable.aggregateRounds ?? []) as AggregateRound[],
      courses: (rowsByTable.courses ?? []) as Course[],
      templates: (rowsByTable.templates ?? []) as StatTemplate[],
      routines: (rowsByTable.routines ?? []) as PracticeRoutine[],
      practiceSessions: (rowsByTable.practiceSessions ?? []) as PracticeSession[],
      journalEntries: (rowsByTable.journalEntries ?? []) as JournalEntry[],
      settings: (rowsByTable.settings ?? []) as Setting[],
      preferences: (rowsByTable.preferences ?? []) as Preferences[],
      ...(courseHoleNotes.length ? { courseHoleNotes } : {}),
      ...extraTables
    }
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
const count = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;
const optionalCount = (value: unknown) => value === null || count(value);
const nullableDistance = (value: unknown) => value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0);
const recordedShots = (value: unknown) => value === undefined || records(value, (shot) => text(shot.id) && shot.id.length > 0
  && [shot.club, shot.type, shot.startLie, shot.finishLie, shot.note].every(text)
  && nullableDistance(shot.startYards) && nullableDistance(shot.finishYards) && optionalCount(shot.penalties));
const validRecordingPlan = (value: unknown, holeCount: number) => value === undefined || (isRecord(value)
  && ["full", "front", "back", "partial"].includes(String(value.layout))
  && count(value.start) && value.start < holeCount
  && count(value.cursor) && value.cursor < holeCount
  && (value.limit === undefined || (count(value.limit) && value.limit > 0 && value.limit <= holeCount)));
const holeRecords = (value: unknown) => records(value, (hole) => Number.isInteger(hole.number) && typeof hole.played === "boolean"
  && [hole.score, hole.par, hole.yardage, hole.putts, hole.penalties].every(nullableNumber) && nullableBoolean(hole.greenInRegulation)
  && isRecord(hole.customValues) && Object.values(hole.customValues).every(scalar) && text(hole.note)
  && [null, "hit", "left", "right", "short", "long", "other"].includes(hole.fairway as string | null)
  && [null, "left", "right", "short", "long", "other"].includes(hole.approachMiss as string | null)
  && recordedShots(hole.shots));
const validTally = (value: unknown, max: number) => value === undefined || (isRecord(value) && count(value.hits) && count(value.recorded) && value.hits <= value.recorded && value.recorded <= max);
const validAggregate = (facts: unknown, limit: number) => isRecord(facts) && count(facts.holesPlayed) && facts.holesPlayed > 0 && facts.holesPlayed <= limit
  && [facts.strokes, facts.par, facts.putts, facts.penalties].every(optionalCount) && validTally(facts.fairways, facts.holesPlayed) && validTally(facts.greens, facts.holesPlayed);
const validRoutine = (row: Record<string, unknown>) => [row.name, row.category, row.description].every(text) && typeof row.isSystem === "boolean"
  && records(row.drills, (drill) => text(drill.id) && text(drill.name) && text(drill.kind) && isRecord(drill.settings));
const roundHeader = (row: Record<string, unknown>) => [row.courseName, row.teeName, row.templateId, row.templateName, row.notes].every(text) && strings(row.tags)
  && (row.catalogCourseId === undefined || text(row.catalogCourseId))
  && (row.catalogLayout === undefined || (text(row.catalogCourseId) && ["front", "back", "full"].includes(String(row.catalogLayout))))
  && validDate(row.startedAt) && (row.completedAt === null || validDate(row.completedAt)) && (row.holeCount === 9 || row.holeCount === 18)
  && (row.entryMode === undefined || ["hole", "table"].includes(String(row.entryMode)))
  && (row.recordingStyle === undefined || ["pocket", "standard", "detailed"].includes(String(row.recordingStyle)))
  && validRecordingPlan(row.recordingPlan, Number(row.holeCount))
  && ["casual", "competitive", "tournament"].includes(String(row.classification)) && ["in-progress", "complete", "abandoned"].includes(String(row.status))
  && typeof row.tournamentMode === "boolean" && statFields(row.templateFields);

const validateRows: Record<typeof tables[number], (row: Record<string, unknown>) => boolean> = {
  rounds: (row) => roundHeader(row) && row.aggregate === undefined && isArray(row.holes)
    && row.holes.length === row.holeCount && holeRecords(row.holes) && row.holes.every((hole, index) => isRecord(hole) && hole.number === index + 1),
  aggregateRounds: (row) => roundHeader(row) && row.status === "complete" && isArray(row.holes) && row.holes.length === 0
    && validAggregate(row.aggregate, Number(row.holeCount)),
  courses: (row) => [row.name, row.normalizedName, row.location].every(text) && records(row.tees, (tee) => text(tee.id) && text(tee.name)
    && isArray(tee.pars) && tee.pars.every(nullableNumber) && isArray(tee.yardages) && tee.yardages.every(nullableNumber)),
  templates: (row) => text(row.name) && text(row.description) && typeof row.isSystem === "boolean" && statFields(row.fields),
  routines: validRoutine,
  practiceSessions: (row) => text(row.routineName) && text(row.notes) && validDate(row.startedAt) && (row.completedAt === null || validDate(row.completedAt))
    && (row.focus === undefined || row.focus === null || text(row.focus))
    && (row.cursor === undefined || row.cursor === null || (isRecord(row.cursor) && text(row.cursor.drillId) && strings(row.cursor.skipped)))
    && (row.routineSnapshotSource === undefined || ["recorded", "legacy-inferred", "unavailable"].includes(String(row.routineSnapshotSource)))
    && (row.routineSnapshot === undefined || row.routineSnapshot === null || (isRecord(row.routineSnapshot) && text(row.routineSnapshot.id) && validRoutine(row.routineSnapshot)))
    && records(row.attempts, (attempt) => text(attempt.id) && text(attempt.drillId) && nullableBoolean(attempt.made) && nullableNumber(attempt.value)
      && text(attempt.target) && text(attempt.unit) && validDate(attempt.createdAt) && (attempt.measurements === undefined || isRecord(attempt.measurements))),
  journalEntries: (row) => text(row.title) && text(row.body) && text(row.kind) && validDate(row.date) && strings(row.tags),
  settings: (row) => scalar(row.value),
  preferences: (row) => row.key === "player" && strings(row.recentCourseIds) && strings(row.favoriteRoutineIds)
    && isRecord(row.filters) && Object.values(row.filters).every(scalar)
};

function validateExtraTableKeys(table: Table, rows: unknown[]): void {
  const { keyPath } = table.schema.primKey;
  try {
    if (!keyPath) throw new Error();
    const keys = rows.map((row) => {
      if (!isRecord(row)) throw new Error();
      const key = Dexie.getByKeyPath(row, keyPath);
      indexedDB.cmp(key, key);
      return key;
    }).sort((a, b) => indexedDB.cmp(a, b));
    if (keys.some((key, index) => index > 0 && indexedDB.cmp(key, keys[index - 1]) === 0)) throw new Error();
  } catch {
    throw new Error(`The backup is missing valid ${table.name} data.`);
  }
}

export function parseBackup(value: unknown): BackupPayload {
  if (!isRecord(value) || value.format !== "pin-local-backup" || (value.version !== 1 && value.version !== 2) || !isRecord(value.data)) {
    throw new Error("This is not a supported Pin backup.");
  }

  for (const table of value.version === 1 ? legacyTables : tables) {
    const keys = new Set<string>();
    const isValid = records(value.data[table], (row) => {
      const key = table === "settings" || table === "preferences" ? row.key : row.id;
      if (typeof key !== "string" || !key || keys.has(key)) return false;
      keys.add(key);
      return validateRows[table](row);
    });
    if (!isValid) throw new Error(`The backup is missing valid ${table} data.`);
  }

  const data = value.data;
  const noteIds = new Set<string>();
  if (data.courseHoleNotes !== undefined && !records(data.courseHoleNotes, ({ id, courseId, hole, text }) => {
    if (typeof courseId !== "string" || !courseId || !count(hole) || hole < 1 || hole > 18 || typeof text !== "string"
      || !text.trim() || text.length > maxCourseNote || id !== courseNoteId(courseId, hole) || noteIds.has(id)) return false;
    noteIds.add(id);
    return true;
  })) throw new Error("The backup is missing valid courseHoleNotes data.");

  // Generically validate any extra tables added by V4 workstreams (e.g. Dexie versions 41-44).
  const extraData: Record<string, unknown[]> = {};
  for (const key of Object.keys(data)) {
    if (knownTableSet.has(key) || internalTables.has(key) || forbiddenTableKeys.has(key)) continue;
    const rows = data[key];
    if (rows === undefined) continue;
    if (!isArray(rows) || !rows.every(isRecord)) throw new Error(`The backup is missing valid ${key} data.`);
    extraData[key] = rows;
  }

  const rounds = data.rounds as Round[];
  const aggregateRounds = value.version === 1 ? [] : data.aggregateRounds as AggregateRound[];
  const roundIds = new Set(rounds.map((round) => round.id));
  if (aggregateRounds.some((round) => roundIds.has(round.id))) throw new Error("The backup contains duplicate round IDs.");
  const routines = data.routines as PracticeRoutine[];
  const routineLookup = new Map(routines.map((routine) => [routine.id, routine]));
  return {
    format: "pin-local-backup",
    version: 2,
    exportedAt: typeof value.exportedAt === "string" ? value.exportedAt : new Date(0).toISOString(),
    data: {
      rounds,
      aggregateRounds,
      courses: data.courses as Course[],
      templates: data.templates as StatTemplate[],
      routines,
      practiceSessions: (data.practiceSessions as PracticeSession[]).map((session) => snapshotLegacySession(session, routineLookup.get(session.routineId ?? ""))),
      journalEntries: data.journalEntries as JournalEntry[],
      settings: data.settings as Setting[],
      preferences: value.version === 1 ? [] : data.preferences as Preferences[],
      ...(data.courseHoleNotes === undefined ? {} : { courseHoleNotes: data.courseHoleNotes as CourseHoleNote[] }),
      ...extraData
    }
  };
}

export async function restoreBackup(value: unknown, database: PinDatabase = db): Promise<void> {
  const backup = parseBackup(value);
  const allTables = database.tables;
  const tableByName = new Map(allTables.map((table) => [table.name, table]));
  const extraTables = Object.entries(backup.data).filter(([name, rows]) => !knownTableSet.has(name) && Array.isArray(rows) && rows.length > 0);
  const unknownTables = extraTables.filter(([name]) => !tableByName.has(name)).map(([name]) => name);
  if (unknownTables.length) {
    throw new Error(`This backup contains tables this version of Pin cannot restore: ${unknownTables.join(", ")}. No local data was changed.`);
  }
  for (const [name, rows] of extraTables) {
    const table = tableByName.get(name);
    if (table && Array.isArray(rows)) validateExtraTableKeys(table, rows);
  }
  await database.transaction("rw", allTables, async () => {
    for (const table of allTables) await table.clear();
    await Promise.all(allTables.map(async (table) => {
      const name = table.name;
      if (internalTables.has(name)) return;
      if (coreTableSet.has(name)) {
        const rows = backup.data[name as typeof tables[number]];
        if (rows.length) await table.bulkPut(rows);
        return;
      }
      if (name === "courseHoleNotes") {
        const notes = backup.data.courseHoleNotes ?? [];
        if (notes.length) await table.bulkPut(notes);
        return;
      }
      const extraRows = backup.data[name];
      if (!Array.isArray(extraRows) || !extraRows.length) return;
      await table.bulkAdd(extraRows);
    }));
  });
}
