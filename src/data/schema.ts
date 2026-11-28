import type { PracticeRoutine, PracticeSession, Preferences } from "../domain/types";

export const schemaV2 = {
  rounds: "&id, courseId, startedAt, status, classification, updatedAt",
  courses: "&id, normalizedName, updatedAt",
  templates: "&id, name, isSystem, updatedAt",
  routines: "&id, name, category, isSystem, updatedAt",
  practiceSessions: "&id, routineId, startedAt, completedAt, updatedAt",
  journalEntries: "&id, date, kind, roundId, practiceSessionId, *tags",
  settings: "&key"
};

export const defaultPreferences: Preferences = { key: "player", recentCourseIds: [], favoriteRoutineIds: [], filters: {} };

export function snapshotLegacySession(session: PracticeSession, routine: PracticeRoutine | undefined): PracticeSession {
  if (session.routineSnapshot !== undefined) return session;
  return {
    ...session,
    routineSnapshot: routine ? structuredClone({ ...routine, name: session.routineName }) : null,
    routineSnapshotSource: routine ? "legacy-inferred" : "unavailable"
  };
}
