import { readPracticeSetup, startPractice, type PracticeSetup } from "../data/practice";
import { db } from "../data/database";
import { getPreferences } from "../data/preferences";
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

export async function compileFocusPractice(
  request: FocusPracticeRequest, now = new Date(), sessions: readonly PracticeSession[] = [], setup?: PracticeSetup
): Promise<PracticeRoutine> {
  if (compiler) return compiler(request);
  if (!request.drillKinds.length) throw new Error("No matching practice drills for this focus.");
  if (!setup) {
    const { filters } = await getPreferences();
    setup = readPracticeSetup(filters);
    if (filters.practiceTime === undefined) setup.minutes = request.minutes;
  }
  return compilePractice({ ...setup, now, sessions,
    goal: { id: request.goalId, title: request.focusTitle, kinds: request.drillKinds } });
}

export async function startFocusPractice(request: FocusPracticeRequest): Promise<string> {
  const [rounds, sessions, preferences] = await Promise.all([db.rounds.toArray(), db.practiceSessions.toArray(), getPreferences()]);
  if (isTournamentRecording(rounds)) throw new Error("Practice planning is paused in Tournament Mode.");
  const routine = await compileFocusPractice(request, new Date(), sessions, readPracticeSetup(preferences.filters));
  const focus = routine.category === "Focus" || compiler ? request.focusTitle : null;
  return (await startPractice(routine, focus)).id;
}
