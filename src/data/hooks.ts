import { useLiveQuery } from "dexie-react-hooks";
import { db, demoDb } from "./database";
import { getPreferences } from "./preferences";
import { listRounds } from "./rounds";

export function useRounds(source: "personal" | "demo" | "none" = "personal") {
  return useLiveQuery(() => source === "demo" ? demoDb.rounds.orderBy("startedAt").toArray()
    : source === "personal" ? listRounds() : [], [source]);
}

export function usePracticeSessions(source: "personal" | "demo" | "none" = "personal") {
  return useLiveQuery(() => source === "demo" ? demoDb.practiceSessions.toArray()
    : source === "personal" ? db.practiceSessions.orderBy("startedAt").reverse().toArray() : [], [source]);
}

export function useCourses() {
  return useLiveQuery(() => db.courses.orderBy("normalizedName").toArray(), []);
}

export function usePracticeRoutines() {
  return useLiveQuery(() => db.routines.orderBy("name").toArray(), []);
}

export function useJournalEntries() {
  return useLiveQuery(() => db.journalEntries.orderBy("date").reverse().toArray(), []);
}

export function usePreferences() {
  return useLiveQuery(getPreferences, []);
}
