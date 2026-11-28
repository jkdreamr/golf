import type { HoleRecord, Round, StatField } from "../domain/types";
import { db } from "./database";

export const columnNames = ["Course", "Date", "Tee", "Holes", "Hole", "Par", "Score", "Putts", "GIR", "Fairway", "Penalties", "Note", "Pin Round ID"] as const;
export type Column = typeof columnNames[number];
export type Cell = string | number | boolean | null;
export type Mapping = Record<Column, number>;
export type Sheet = { headers: string[]; rows: Cell[][] };
type ImportedRound = Round & { hasSpreadsheetId: boolean };
type RoundMetadata = Pick<Round, "courseName" | "startedAt" | "teeName" | "holeCount">;

export function defaultMapping(headers: string[]): Mapping {
  return Object.fromEntries(columnNames.map((name) => [name, headers.findIndex((header) => header.trim().toLowerCase() === name.toLowerCase())])) as Mapping;
}

export async function readSheet(file: File): Promise<Sheet> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(await file.arrayBuffer(), { cellDates: true, raw: /\.csv$/i.test(file.name) });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) throw new Error("No worksheet found.");
  const [head, ...rows] = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: null, blankrows: false });
  if (!head?.length || !rows.length) throw new Error("Use a header row followed by at least one data row.");
  return {
    headers: head.map((item, index) => String(item ?? `Column ${index + 1}`)),
    rows: rows.map((row) => row.map((item) => item instanceof Date ? item.toISOString() : item as Cell))
  };
}

function optionalInteger(cell: Cell, lower: number, upper: number): number | null {
  if (cell === null || (typeof cell === "string" && !cell.trim())) return null;
  const value = Number(cell);
  if (typeof cell === "boolean" || !Number.isInteger(value) || value < lower || value > upper) throw new Error(`Expected a whole number from ${lower} to ${upper}.`);
  return value;
}

function roundKey(round: RoundMetadata, when = round.startedAt): string {
  return JSON.stringify([round.courseName.trim().toLowerCase(), when, round.teeName.trim().toLowerCase(), round.holeCount]);
}

function localRoundKey(round: RoundMetadata): string {
  const date = new Date(round.startedAt);
  return roundKey(round, `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`);
}

function importDate(raw: string): Date {
  const calendar = /^\d{4}-\d{2}-\d{2}/.exec(raw)?.[0];
  if (calendar) {
    const utcDate = new Date(`${calendar}T00:00:00.000Z`);
    if (!Number.isFinite(utcDate.getTime()) || utcDate.toISOString().slice(0, 10) !== calendar) return new Date(NaN);
  }
  return new Date(calendar === raw ? `${raw}T12:00:00` : raw);
}

export function previewImport(sheet: Sheet, mapping: Mapping): { rounds: ImportedRound[]; errors: string[]; warnings: string[] } {
  const used = new Set(Object.values(mapping));
  const fields = sheet.headers.flatMap((label, index): Array<{ index: number; field: StatField }> => used.has(index) ? [] : [{
    index, field: { id: `import:${index}:${label}`, label, kind: "text", unit: "", choices: [], min: null, max: null }
  }]);
  const errors = new Map<number, string>();
  const warnings: string[] = [];
  const parsedRows: Array<{ index: number; metadata: RoundMetadata; id: string; hole: HoleRecord }> = [];
  const idsByKey = new Map<string, Set<string>>();
  const groups = new Map<string, ImportedRound>();
  const now = new Date().toISOString();
  if (["Course", "Date", "Hole", "Score"].some((col) => mapping[col as Column] < 0)) return { rounds: [], errors: ["Map Course, Date, Hole and Score. Score cells may be blank when unknown."], warnings };
  sheet.rows.forEach((row, index) => {
    function cell(column: Column): Cell { return row[mapping[column]] ?? null; }
    try {
      const courseName = String(cell("Course") ?? "").trim();
      const rawDate = String(cell("Date") ?? "").trim();
      const date = importDate(rawDate);
      const teeName = String(cell("Tee") ?? "").trim();
      const number = optionalInteger(cell("Hole"), 1, 18);
      const size = optionalInteger(cell("Holes"), 9, 18);
      if (!courseName || !rawDate || !Number.isFinite(date.getTime()) || number === null) throw new Error("Course, valid date and hole number are required.");
      if (size !== null && size !== 9 && size !== 18) throw new Error("Holes must be 9 or 18.");
      const holeCount = size === 9 ? 9 : 18;
      if (number > holeCount) throw new Error("Hole exceeds round length.");
      const rawGIR = String(cell("GIR") ?? "").trim().toLowerCase();
      const greenInRegulation = rawGIR === "" ? null : ["yes", "true", "1"].includes(rawGIR) ? true : ["no", "false", "0"].includes(rawGIR) ? false : undefined;
      if (greenInRegulation === undefined) throw new Error("GIR must be yes/no or blank.");
      const fairway = String(cell("Fairway") ?? "").trim().toLowerCase() as HoleRecord["fairway"];
      if (fairway && !["hit", "left", "right", "short", "long", "other"].includes(fairway)) throw new Error("Fairway must be hit, left, right, short, long, other, or blank.");
      const startedAt = date.toISOString();
      const metadata: RoundMetadata = { courseName, startedAt, teeName, holeCount };
      const rawId = String(cell("Pin Round ID") ?? "").trim();
      const id = rawId.startsWith("pin:") ? rawId.slice(4) : rawId;
      const hole: HoleRecord = {
        number, played: true, par: optionalInteger(cell("Par"), 3, 6), yardage: null, score: optionalInteger(cell("Score"), 1, 99),
        putts: optionalInteger(cell("Putts"), 0, 99), penalties: optionalInteger(cell("Penalties"), 0, 99),
        greenInRegulation, fairway: fairway || null, approachMiss: null,
        customValues: Object.fromEntries(fields.map(({ index: column, field }) => [field.id, row[column] ?? null])),
        note: String(cell("Note") ?? "")
      };
      parsedRows.push({ index, metadata, id, hole });
      if (id) {
        const key = roundKey(metadata);
        const ids = idsByKey.get(key) ?? new Set<string>();
        ids.add(id);
        idsByKey.set(key, ids);
      }
    } catch (cause) {
      errors.set(index, cause instanceof Error ? cause.message : "Invalid cells.");
    }
  });
  for (const { index, metadata, id: rowId, hole } of parsedRows) {
    const details = roundKey(metadata);
    const candidates = idsByKey.get(details);
    const id = rowId || (candidates?.size === 1 ? [...candidates][0] : "");
    const key = id ? `pin:${id}` : details;
    const existing = groups.get(key);
    if (existing && roundKey(existing) !== details) {
      errors.set(index, "Conflicting round details for this Pin Round ID.");
      continue;
    }
    if (existing?.holes[hole.number - 1].played) {
      errors.set(index, "Duplicate hole in this round.");
      continue;
    }
    const round: ImportedRound = existing ?? {
      id: id || crypto.randomUUID(), hasSpreadsheetId: Boolean(id),
      ...metadata, courseId: null, teeId: null, completedAt: metadata.startedAt,
      status: "complete", classification: "casual", tournamentMode: false, templateId: "imported", templateName: "Imported",
      templateFields: fields.map(({ field }) => field),
      holes: Array.from({ length: metadata.holeCount }, (_, i) => ({
        number: i + 1, played: false, par: null, yardage: null, score: null, putts: null, penalties: null, greenInRegulation: null,
        fairway: null, approachMiss: null, customValues: {}, note: ""
      })),
      notes: "", tags: [], createdAt: now, updatedAt: now
    };
    round.holes[hole.number - 1] = hole;
    groups.set(key, round);
    if (hole.score !== null && hole.putts !== null && hole.putts > hole.score) {
      warnings.push(`Row ${index + 2}: Putts exceed strokes. Both values will be kept.`);
    }
  }
  return {
    rounds: [...groups.values()],
    warnings,
    errors: [...errors.entries()].sort(([a], [b]) => a - b).map(([index, error]) => `Row ${index + 2}: ${error}`)
  };
}

export async function importRounds(rounds: ImportedRound[]): Promise<{ added: number; skipped: number }> {
  return db.transaction("rw", [db.rounds, db.aggregateRounds], async () => {
    const stored = await db.rounds.toArray();
    const storedKeys = new Set(stored.map(localRoundKey));
    const ids = new Set([...stored.map((round) => round.id), ...await db.aggregateRounds.toCollection().primaryKeys()]);
    const additions: Round[] = [];
    for (const { hasSpreadsheetId, ...round } of rounds) {
      const key = localRoundKey(round);
      if (ids.has(round.id) || (!hasSpreadsheetId && storedKeys.has(key))) continue;
      ids.add(round.id);
      additions.push(round);
    }
    await db.rounds.bulkAdd(additions);
    return { added: additions.length, skipped: rounds.length - additions.length };
  });
}

export async function exportSheet(rounds: Round[], format: "csv" | "xlsx") {
  const XLSX = await import("xlsx");
  const fields = new Map(rounds.flatMap((round) => round.templateFields.map((field) => [field.id, field.label] as const)));
  const rows = rounds.flatMap((round) => round.holes.filter((hole) => hole.played).map((hole) => [
    round.courseName, round.startedAt, round.teeName, round.holeCount, hole.number, hole.par, hole.score, hole.putts, hole.greenInRegulation, hole.fairway, hole.penalties, hole.note, `pin:${round.id}`,
    ...[...fields.keys()].map((id) => hole.customValues[id] ?? null)
  ]));
  const cells = [[...columnNames, ...fields.values()], ...rows];
  const safeRows = format === "csv" ? cells.map((row) => row.map((value) => typeof value === "string" && /^[\t\r\n\s]*[=+@-]/.test(value) ? `'${value}` : value)) : cells;
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(safeRows), "Rounds");
  XLSX.writeFile(workbook, `pin-rounds.${format}`);
}
