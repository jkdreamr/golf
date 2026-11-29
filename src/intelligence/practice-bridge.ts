import { startPractice } from "../data/practice";
import { db } from "../data/database";
import type { PracticeRoutine, PracticeSession } from "../domain/types";
import { compilePractice } from "../practice/compiler";
import { isTournamentRecording } from "./ask-pin";
import type { PracticeRequest } from "./goals";

export type FocusPracticeRequest = PracticeRequest & { focusTitle: string };
export type PracticeCompiler = (request: FocusPracticeRequest) => PracticeRoutine | Promise<PracticeRoutine>;

let compiler: PracticeCompiler | undefined;

export function registerPracticeCompiler(fn: PracticeCompiler): () => void {
  compiler = fn;
  return () => { if (compiler === fn) compiler = undefined; };
}

export async function compileFocusPractice(request: FocusPracticeRequest, now = new Date(), sessions: readonly PracticeSession[] = []): Promise<PracticeRoutine> {
  if (compiler) return compiler(request);
  if (!request.drillKinds.length) throw new Error("No matching practice drills for this focus.");
  const clubs = [...new Set(sessions.filter((s) => s.routineSnapshotSource === "recorded").flatMap((s) =>
    s.attempts.flatMap(({ measurements }) => typeof measurements?.club === "string" && typeof measurements?.carry === "number" ? [measurements.club] : [])))];
  return compilePractice({ now, minutes: request.minutes, facility: "full", clubs, measureCarry: clubs.length > 0, sessions,
    goal: { id: request.goalId, title: request.focusTitle, kinds: request.drillKinds } });
}

export async function startFocusPractice(request: FocusPracticeRequest): Promise<string> {
  const [rounds, sessions] = await Promise.all([db.rounds.toArray(), db.practiceSessions.toArray()]);
  if (isTournamentRecording(rounds)) throw new Error("Practice planning is paused in Tournament Mode.");
  const routine = await compileFocusPractice(request, new Date(), sessions);
  return (await startPractice(routine, request.focusTitle)).id;
}
