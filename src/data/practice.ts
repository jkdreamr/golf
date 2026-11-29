import type { PracticeAttempt, PracticeCursor, PracticeRoutine, PracticeSession } from "../domain/types";
import { isTournamentRecording } from "../intelligence/ask-pin";
import { FACILITIES, PRACTICE_TIMES, type Facility } from "../practice/compiler";
import { db } from "./database";
import { getPreferences } from "./preferences";

export interface PracticeSetup {
  minutes: number;
  facility: Facility;
  clubs: string[];
  measureCarry: boolean;
}

export function readPracticeSetup(filters: Awaited<ReturnType<typeof getPreferences>>["filters"] = {}): PracticeSetup {
  const { practiceTime, practiceFacility, practiceClubs, practiceCarry } = filters;
  return {
    minutes: PRACTICE_TIMES.find((minutes) => minutes === practiceTime) ?? 10,
    facility: typeof practiceFacility === "string" && Object.hasOwn(FACILITIES, practiceFacility) ? practiceFacility as Facility : "green",
    clubs: typeof practiceClubs === "string" ? practiceClubs.split(",").filter(Boolean) : [],
    measureCarry: practiceCarry === true
  };
}

export function savePracticeSetup(setup: PracticeSetup) {
  return db.transaction("rw", db.preferences, async () => {
    const previous = await getPreferences();
    await db.preferences.put({ ...previous, filters: { ...previous.filters, practiceTime: setup.minutes, practiceFacility: setup.facility,
      practiceClubs: setup.clubs.join(","), practiceCarry: setup.measureCarry } });
  });
}

function id(): string {
  return crypto.randomUUID();
}

export async function createRoutine(input: Omit<PracticeRoutine, "id" | "createdAt" | "updatedAt" | "isSystem">): Promise<PracticeRoutine> {
  const now = new Date().toISOString();
  const routine: PracticeRoutine = { ...input, id: id(), isSystem: false, createdAt: now, updatedAt: now };
  await db.routines.add(routine);
  return routine;
}

export async function startPractice(routine: PracticeRoutine, focus: string | null = null): Promise<PracticeSession> {
  const now = new Date().toISOString();
  const session: PracticeSession = {
    id: id(),
    routineId: routine.id,
    routineName: routine.name,
    routineSnapshot: structuredClone(routine),
    routineSnapshotSource: "recorded",
    focus,
    startedAt: now,
    completedAt: null,
    attempts: [],
    notes: "",
    createdAt: now,
    updatedAt: now
  };
  await db.transaction("rw", db.rounds, db.practiceSessions, async () => {
    if ((focus || routine.category === "Rehearsal" || routine.drills.some((drill) => drill.settings.compiled)) &&
      isTournamentRecording(await db.rounds.toArray())) throw new Error("Practice planning is paused in Tournament Mode.");
    await db.practiceSessions.add(session);
  });
  return session;
}

export async function addPracticeAttempt(
  sessionId: string,
  value: Omit<PracticeAttempt, "id" | "createdAt">
): Promise<PracticeSession> {
  return db.transaction("rw", db.practiceSessions, async () => {
    const session = await db.practiceSessions.get(sessionId);
    if (!session) throw new Error("Practice session not found.");
    const attempt: PracticeAttempt = { ...value, id: id(), createdAt: new Date().toISOString() };
    const updated = {
      ...session,
      attempts: [...session.attempts, attempt],
      updatedAt: new Date().toISOString()
    };
    await db.practiceSessions.put(updated);
    return updated;
  });
}

export async function undoPracticeAttempt(sessionId: string): Promise<PracticeSession> {
  return db.transaction("rw", db.practiceSessions, async () => {
    const session = await db.practiceSessions.get(sessionId);
    if (!session) throw new Error("Practice session not found.");
    const updated = {
      ...session,
      attempts: session.attempts.slice(0, -1),
      updatedAt: new Date().toISOString()
    };
    await db.practiceSessions.put(updated);
    return updated;
  });
}

export async function updatePracticeNotes(sessionId: string, notes: string): Promise<PracticeSession> {
  return db.transaction("rw", db.practiceSessions, async () => {
    const session = await db.practiceSessions.get(sessionId);
    if (!session) throw new Error("Practice session not found.");
    const updated = { ...session, notes, updatedAt: new Date().toISOString() };
    await db.practiceSessions.put(updated);
    return updated;
  });
}

export async function finishPractice(sessionId: string): Promise<PracticeSession> {
  return db.transaction("rw", db.practiceSessions, async () => {
    const session = await db.practiceSessions.get(sessionId);
    if (!session) throw new Error("Practice session not found.");
    const now = new Date().toISOString();
    const updated = { ...session, completedAt: now, updatedAt: now };
    await db.practiceSessions.put(updated);
    return updated;
  });
}

type AttemptInput = Omit<PracticeAttempt, "id" | "createdAt">;

async function changeSession(sessionId: string, change: (session: PracticeSession) => Partial<PracticeSession>): Promise<PracticeSession> {
  return db.transaction("rw", db.practiceSessions, async () => {
    const session = await db.practiceSessions.get(sessionId);
    if (!session) throw new Error("Practice session not found.");
    const updated = { ...session, ...change(session), updatedAt: new Date().toISOString() };
    await db.practiceSessions.put(updated);
    return updated;
  });
}

export function addPracticeAttempts(sessionId: string, values: AttemptInput[], cursor?: PracticeCursor | null): Promise<PracticeSession> {
  const createdAt = new Date().toISOString();
  return changeSession(sessionId, (session) => ({
    attempts: [...session.attempts, ...values.map((value) => ({ ...value, id: id(), createdAt }))],
    ...(cursor === undefined ? {} : { cursor })
  }));
}

export function updatePracticeAttempt(sessionId: string, attemptId: string, patch: Partial<Omit<PracticeAttempt, "id" | "createdAt" | "drillId">>): Promise<PracticeSession> {
  return changeSession(sessionId, (session) => {
    if (!session.attempts.some((attempt) => attempt.id === attemptId)) throw new Error("Practice attempt not found.");
    return { attempts: session.attempts.map((attempt) => attempt.id === attemptId ? { ...attempt, ...patch } : attempt) };
  });
}

export function removePracticeAttempt(sessionId: string, attemptId: string): Promise<PracticeSession> {
  return changeSession(sessionId, (session) => ({ attempts: session.attempts.filter((attempt) => attempt.id !== attemptId) }));
}

export function setPracticeCursor(sessionId: string, cursor: PracticeCursor | null): Promise<PracticeSession> {
  return changeSession(sessionId, () => ({ cursor }));
}

export function reopenPractice(sessionId: string): Promise<PracticeSession> {
  return changeSession(sessionId, () => ({ completedAt: null }));
}
