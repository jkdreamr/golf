import type { PracticeRoutine, PracticeSession } from "../domain/types";

export function readSessionRoutine(session: PracticeSession, routines: readonly PracticeRoutine[]): PracticeRoutine | null {
  return session.routineSnapshot === undefined ? routines.find((item) => item.id === session.routineId) ?? null : session.routineSnapshot;
}
