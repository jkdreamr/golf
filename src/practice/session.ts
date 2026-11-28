import type { PracticeRoutine, PracticeSession } from "../domain/types";

/** The protocol a session was recorded against. Never falls back to the current routine. */
export function sessionRoutine(session: PracticeSession): PracticeRoutine | null {
  return session.routineSnapshotSource === "recorded" || session.routineSnapshotSource === undefined ? session.routineSnapshot ?? null : null;
}

/** Only sessions with a recorded snapshot resume into live recording; legacy ones are finished as logged. */
export function canResume(session: PracticeSession): boolean {
  return session.completedAt === null && sessionRoutine(session) !== null && (session.routineSnapshot?.drills.length ?? 0) > 0;
}

export function readSessionRoutine(session: PracticeSession, routines: readonly PracticeRoutine[]): PracticeRoutine | null {
  return session.routineSnapshot === undefined ? routines.find((item) => item.id === session.routineId) ?? null : session.routineSnapshot;
}

export function sessionMinutes(session: PracticeSession): number | null {
  const end = session.completedAt ?? session.attempts.at(-1)?.createdAt;
  if (!end) return null;
  const minutes = Math.round((Date.parse(end) - Date.parse(session.startedAt)) / 60000);
  return Number.isFinite(minutes) && minutes >= 0 ? minutes : null;
}
