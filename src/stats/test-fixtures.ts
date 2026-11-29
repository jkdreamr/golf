import type { DrillKind, HoleRecord, PracticeAttempt, PracticeSession, Round } from "../domain/types";

export function fixtureDate(day: number) {
  return new Date(Date.UTC(2025, 0, day)).toISOString();
}

export function fixtureRound(day: number, holes: Partial<HoleRecord>[], patch: Partial<Round> = {}): Round {
  return {
    id: `round-${day}`, courseId: null, courseName: "Test Course", teeId: null, teeName: "", holeCount: holes.length >= 18 ? 18 : 9,
    startedAt: fixtureDate(day), completedAt: fixtureDate(day), status: "complete", classification: "casual", tournamentMode: false,
    templateId: "default", templateName: "Default", templateFields: [], notes: "", tags: [], createdAt: fixtureDate(day), updatedAt: fixtureDate(day),
    holes: holes.map((values, index) => ({
      number: index + 1, par: 4, yardage: null, played: true, score: 4, putts: null, fairway: null, greenInRegulation: null,
      approachMiss: null, penalties: null, customValues: {}, note: "", ...values
    })),
    ...patch
  };
}

export function fixtureSession(day: number, kind: DrillKind, attempts: Partial<PracticeAttempt>[]): PracticeSession {
  return {
    id: `session-${day}`, routineId: kind, routineName: kind, startedAt: fixtureDate(day), completedAt: fixtureDate(day),
    routineSnapshotSource: "recorded", routineSnapshot: {
      id: kind, name: kind, category: kind, description: "", isSystem: false, createdAt: fixtureDate(day), updatedAt: fixtureDate(day),
      drills: [{ id: kind, name: kind, kind, target: null, unit: "", notes: "", settings: {} }]
    },
    attempts: attempts.map((values, index) => ({
      id: `attempt-${day}-${index + 1}`, drillId: kind, made: null, score: null, value: null, unit: "", target: "",
      measurements: {}, note: "", createdAt: fixtureDate(day), ...values
    })),
    notes: "", createdAt: fixtureDate(day), updatedAt: fixtureDate(day)
  };
}

export const repeat = <T,>(length: number, value: T): T[] => Array.from({ length }, () => value);
