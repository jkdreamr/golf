import { startPractice } from "../data/practice";
import { DEFAULT_ROUTINES } from "../data/templates";
import type { PracticeRoutine } from "../domain/types";
import type { PracticeRequest } from "./goals";

export type FocusPracticeRequest = PracticeRequest & { focusTitle: string };
export type PracticeCompiler = (request: FocusPracticeRequest) => PracticeRoutine | Promise<PracticeRoutine>;

let compiler: PracticeCompiler | undefined;

export function registerPracticeCompiler(fn: PracticeCompiler): () => void {
  compiler = fn;
  return () => { if (compiler === fn) compiler = undefined; };
}

function localRoutine(request: FocusPracticeRequest, now: Date): PracticeRoutine {
  const seed = DEFAULT_ROUTINES.flatMap(({ drills }) => drills);
  const drills = [...new Set(request.drillKinds)].flatMap((kind) => {
    const match = seed.find((drill) => drill.kind === kind);
    return match ? [structuredClone(match)] : [];
  });
  if (!drills.length) throw new Error("No matching practice drills for this focus.");
  const date = now.toISOString();
  return {
    id: `focus-${request.goalId}-${date.slice(0, 10)}`, name: `${request.focusTitle} practice`, category: "Focus",
    description: "", drills, isSystem: false, createdAt: date, updatedAt: date
  };
}

export async function compileFocusPractice(request: FocusPracticeRequest, now = new Date()): Promise<PracticeRoutine> {
  return compiler ? compiler(request) : localRoutine(request, now);
}

export async function startFocusPractice(request: FocusPracticeRequest): Promise<string> {
  const routine = await compileFocusPractice(request);
  return (await startPractice(routine, request.focusTitle)).id;
}
