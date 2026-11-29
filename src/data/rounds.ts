import type { AggregateRound, FairwayResult, HoleRecord, MissDirection, Round, RoundClassification, RoundStartInput } from "../domain/types";
import { db } from "./database";

function createId(): string {
  return crypto.randomUUID();
}

function createHole(number: number, par: number | null, yardage: number | null): HoleRecord {
  return {
    number,
    par,
    yardage,
    played: false,
    score: null,
    putts: null,
    fairway: null,
    greenInRegulation: null,
    approachMiss: null,
    penalties: null,
    customValues: {},
    note: ""
  };
}

function normalizeCourseName(name: string): string {
  return name.trim().toLocaleLowerCase();
}

export async function createRound(input: RoundStartInput): Promise<Round> {
  const now = new Date().toISOString();
  const courseName = input.courseName.trim();
  const teeName = input.teeName?.trim() || "";
  let courseId: string | null = null;
  let teeId: string | null = null;
  let pars = input.pars;
  let yardages = input.yardages;

  if (courseName && !input.catalogCourseId) {
    const normalizedName = normalizeCourseName(courseName);
    const course = await db.transaction("rw", db.courses, async () => {
      const existing = await db.courses.where("normalizedName").equals(normalizedName).first();
      const existingTee = existing?.tees.find((candidate) => normalizeCourseName(candidate.name) === normalizeCourseName(teeName));
      const cardLength = Math.max(input.holeCount, existingTee?.pars.length ?? 0, existingTee?.yardages.length ?? 0);
      const tee = teeName || input.pars?.some((value) => typeof value === "number") || input.yardages?.some((value) => typeof value === "number") || existingTee
        ? {
            id: existingTee?.id ?? createId(),
            name: teeName,
            pars: Array.from({ length: cardLength }, (_, index) => teeValue(input.pars?.[index], existingTee?.pars[index])),
            yardages: Array.from({ length: cardLength }, (_, index) => teeValue(input.yardages?.[index], existingTee?.yardages[index]))
          }
        : null;

      if (existing) {
        const tees = tee
          ? [...existing.tees.filter((candidate) => candidate.id !== tee.id), tee]
          : existing.tees;
        const updated = {
          ...existing,
          location: input.location?.trim() ?? existing.location,
          tees,
          updatedAt: now
        };
        await db.courses.put(updated);
        return updated;
      }

      const created = {
        id: createId(),
        name: courseName,
        normalizedName,
        location: input.location?.trim() ?? "",
        tees: tee ? [tee] : [],
        createdAt: now,
        updatedAt: now
      };
      await db.courses.add(created);
      return created;
    });

    courseId = course.id;
    const tee = course.tees.find((tee) => normalizeCourseName(tee.name) === normalizeCourseName(teeName));
    teeId = tee?.id ?? null;
    pars = tee?.pars ?? pars;
    yardages = tee?.yardages ?? yardages;
  }

  const round: Round = {
    id: createId(),
    courseId,
    ...(input.catalogCourseId ? { catalogCourseId: input.catalogCourseId, catalogLayout: input.catalogLayout } : {}),
    courseName,
    teeId,
    teeName,
    holeCount: input.holeCount,
    startedAt: input.startedAt ?? now,
    completedAt: null,
    status: "in-progress",
    entryMode: input.entryMode ?? "hole",
    ...(input.recordingStyle ? { recordingStyle: input.recordingStyle } : {}),
    ...(input.recordingPlan ? { recordingPlan: input.recordingPlan } : {}),
    classification: input.classification ?? "casual",
    tournamentMode: input.tournamentMode ?? false,
    templateId: input.templateId ?? "essential",
    templateName: input.templateName ?? "Essential",
    templateFields: input.templateFields ?? [],
    holes: Array.from({ length: input.holeCount }, (_, index) =>
      createHole(index + 1, pars?.[index] ?? null, yardages?.[index] ?? null)
    ),
    notes: "",
    tags: [],
    createdAt: now,
    updatedAt: now
  };

  await db.rounds.add(round);
  return round;
}

function teeValue(edited: number | null | undefined, saved: number | null | undefined) {
  return edited === undefined ? saved ?? null : edited;
}

export async function saveRound(round: Round): Promise<Round> {
  const updated = { ...round, updatedAt: new Date().toISOString() };
  if (round.aggregate) {
    if (round.status !== "complete" || round.holes.length) throw new Error("Round totals cannot contain hole records.");
    const aggregate: AggregateRound = { ...updated, status: round.status, holes: [], aggregate: round.aggregate };
    await db.transaction("rw", [db.rounds, db.aggregateRounds], async () => {
      if (await db.rounds.get(round.id)) throw new Error("A hole-by-hole round already uses this ID.");
      await db.aggregateRounds.put(aggregate);
    });
  } else {
    await db.transaction("rw", [db.rounds, db.aggregateRounds], async () => {
      if (await db.aggregateRounds.get(round.id)) throw new Error("A totals-only round already uses this ID.");
      await db.rounds.put(updated);
    });
  }
  return updated;
}

export async function createAggregateRound(input: {
  courseName: string; startedAt: string; holeCount: 9 | 18; strokes: number;
  putts: number | null; penalties: number | null; par: number | null; classification: RoundClassification;
}): Promise<Round> {
  const { courseName, startedAt, holeCount, strokes, putts, penalties, par, classification } = input;
  if (!courseName.trim() || !Number.isFinite(Date.parse(startedAt))) throw new Error("Enter a course and valid date.");
  if ((holeCount !== 9 && holeCount !== 18) || !Number.isInteger(strokes) || strokes < holeCount ||
    [putts, penalties].some((value) => value !== null && (!Number.isInteger(value) || value < 0 || value > strokes)) ||
    (putts ?? 0) + (penalties ?? 0) > strokes ||
    (par !== null && (!Number.isInteger(par) || par < 1))) throw new Error("Check the round totals.");
  const now = new Date().toISOString();
  return saveRound({
    id: createId(), courseName: courseName.trim(), courseId: null, teeName: "", teeId: null,
    startedAt, completedAt: startedAt, holeCount, status: "complete", classification, tournamentMode: false,
    templateId: "essential", templateName: "Essential", templateFields: [], holes: [],
    aggregate: { holesPlayed: holeCount, strokes, putts, penalties, par }, notes: "", tags: [], createdAt: now, updatedAt: now
  });
}

export function applyHoleChanges(hole: HoleRecord, changes: Partial<Omit<HoleRecord, "number">>): HoleRecord {
  const next = { ...hole, ...changes, number: hole.number };
  const count = (value: number | null, min: number) => value === null || !Number.isFinite(value) ? null : Math.max(min, Math.trunc(value));
  if (changes.score !== undefined) next.score = count(changes.score, 1);
  if (changes.putts !== undefined) next.putts = count(changes.putts, 0);
  if (changes.penalties !== undefined) next.penalties = count(changes.penalties, 0);
  if (next.greenInRegulation === true) next.approachMiss = null;
  const hasEnteredValue =
    next.score !== null ||
    next.putts !== null ||
    next.fairway !== null ||
    next.greenInRegulation !== null ||
    next.approachMiss !== null ||
    next.penalties !== null ||
    Object.values(next.customValues).some((value) => value !== null && value !== "") ||
    next.note.trim().length > 0 ||
    !!next.shots?.length;
  return { ...next, played: changes.played ?? hasEnteredValue };
}

export async function updateRoundDetails(roundId: string, changes: Partial<Pick<Round, "notes" | "classification" | "entryMode" | "recordingStyle" | "recordingPlan">>): Promise<void> {
  await db.rounds.update(roundId, { ...changes, updatedAt: new Date().toISOString() });
}

export async function saveHole(
  roundId: string,
  holeIndex: number,
  changes: Partial<Omit<HoleRecord, "number">>
): Promise<Round> {
  return db.transaction("rw", db.rounds, async () => {
    const round = await db.rounds.get(roundId);
    if (!round) throw new Error("Round not found.");
    if (!Number.isInteger(holeIndex) || holeIndex < 0 || holeIndex >= round.holes.length) {
      throw new RangeError("Hole index is outside this round.");
    }

    const holes = round.holes.map((hole, index) => index === holeIndex ? applyHoleChanges(hole, changes) : hole);

    const updated = { ...round, holes, updatedAt: new Date().toISOString() };
    await db.rounds.put(updated);
    return updated;
  });
}

export async function finishRound(roundId: string, status: "complete" | "abandoned" = "complete"): Promise<Round> {
  return db.transaction("rw", db.rounds, async () => {
    const round = await db.rounds.get(roundId);
    if (!round) throw new Error("Round not found.");
    const now = new Date().toISOString();
    const updated = { ...round, status, completedAt: now, updatedAt: now };
    await db.rounds.put(updated);
    return updated;
  });
}

export async function updateFairway(roundId: string, holeIndex: number, result: FairwayResult): Promise<Round> {
  return saveHole(roundId, holeIndex, { fairway: result });
}

export async function updateApproachMiss(roundId: string, holeIndex: number, result: MissDirection): Promise<Round> {
  return saveHole(roundId, holeIndex, { approachMiss: result });
}

export async function resumeActiveRound(): Promise<Round | undefined> {
  return db.rounds.where("status").equals("in-progress").first();
}

export async function listRounds(): Promise<Round[]> {
  const rows = await db.transaction("r", [db.rounds, db.aggregateRounds], () => Promise.all([db.rounds.toArray(), db.aggregateRounds.toArray()]));
  return rows.flat().sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
}
