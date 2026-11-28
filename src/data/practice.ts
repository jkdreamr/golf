import type { PracticeAttempt, PracticeCursor, PracticeRoutine, PracticeSession } from "../domain/types";
import { db } from "./database";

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
  await db.practiceSessions.add(session);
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
