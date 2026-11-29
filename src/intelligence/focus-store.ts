import { db } from "../data/database";
import { createJournalEntry } from "../data/journal";
import { listRounds } from "../data/rounds";
import { DEFAULT_PRACTICE_CONTEXT, evaluateGoal, GOALS, type Facility, type GoalId, type PracticeContext } from "./goals";
import { isDateString, isObject, readJsonSetting, writeJsonSetting } from "./settings-json";
import type { Measure } from "./types";

const KEY = "pin.focus";

export interface ActiveFocus {
  goalId: GoalId;
  startedAt: string;
  target: number | null;
  note: string;
}

export interface FocusHistoryEntry extends Omit<ActiveFocus, "note"> {
  endedAt: string;
  outcome: "completed" | "dismissed" | "changed";
}

/** A focus the golfer wrote themselves. It has no computed reading and never feeds analytics. */
export interface OwnFocus {
  title: string;
  note: string;
  startedAt: string;
}

export interface FocusState {
  version: 1;
  active: ActiveFocus | null;
  history: FocusHistoryEntry[];
  dismissedSuggestions: GoalId[];
  /** Additive; absent in stores written before V4. */
  own?: OwnFocus | null;
  practice?: PracticeContext;
}

const FACILITIES: readonly Facility[] = ["putting-green", "short-game", "range", "course"];

function isOwnFocus(value: unknown): value is OwnFocus {
  return isObject(value) && typeof value.title === "string" && value.title.trim().length > 0 && typeof value.note === "string" && isDateString(value.startedAt);
}

function isPracticeContext(value: unknown): value is PracticeContext {
  return isObject(value) && typeof value.minutes === "number" && Number.isFinite(value.minutes) && value.minutes > 0
    && Array.isArray(value.facilities) && value.facilities.every((f) => FACILITIES.includes(f as Facility));
}

export function isGoalId(value: unknown): value is GoalId {
  return typeof value === "string" && Object.hasOwn(GOALS, value);
}

function isTarget(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0);
}

function isFocusRecord(value: unknown): value is Omit<ActiveFocus, "note"> & Record<string, unknown> {
  return isObject(value) && isGoalId(value.goalId) && isDateString(value.startedAt) && isTarget(value.target);
}

function isActiveFocus(value: unknown): value is ActiveFocus {
  return isFocusRecord(value) && typeof value.note === "string";
}

function isHistoryEntry(value: unknown): value is FocusHistoryEntry {
  return isFocusRecord(value) && isDateString(value.endedAt)
    && (value.outcome === "completed" || value.outcome === "dismissed" || value.outcome === "changed");
}

export async function readFocusState(): Promise<FocusState> {
  const stored = await readJsonSetting(KEY);
  if (!isObject(stored) || stored.version !== 1 || (stored.active !== null && !isActiveFocus(stored.active))
    || !Array.isArray(stored.history) || !stored.history.every(isHistoryEntry)
    || !Array.isArray(stored.dismissedSuggestions) || !stored.dismissedSuggestions.every(isGoalId)) {
    return { version: 1, active: null, history: [], dismissedSuggestions: [], own: null, practice: DEFAULT_PRACTICE_CONTEXT };
  }
  return {
    version: 1, active: stored.active, history: stored.history, dismissedSuggestions: stored.dismissedSuggestions,
    own: isOwnFocus(stored.own) ? stored.own : null,
    practice: isPracticeContext(stored.practice) ? stored.practice : DEFAULT_PRACTICE_CONTEXT
  };
}

function validateTarget(goalId: GoalId, target: number | null): void {
  const max = GOALS[goalId].unit === "proportion" ? 1 : goalId === "three-putts" ? 18 : Infinity;
  if (!isTarget(target) || (target !== null && target > max)) throw new RangeError("Enter a valid focus target.");
}

function archive(state: FocusState, outcome: FocusHistoryEntry["outcome"], date: string): void {
  if (!state.active) return;
  const { goalId, startedAt, target } = state.active;
  state.history.push({ goalId, startedAt, endedAt: date, target, outcome });
  state.active = null;
}

function displayValue(value: number, unit: string): string {
  return unit === "proportion" ? `${Number((value * 100).toFixed(2))}%` : `${Number(value.toFixed(2))} ${unit}`;
}

function describeMeasure(label: string, metric: Measure): string {
  if (metric.value === null) return `${label}: not recorded (${metric.n}/${metric.eligible} outcomes).`;
  return `${label}: ${displayValue(metric.value, metric.unit)} (${metric.n}/${metric.eligible} outcomes).`;
}

async function journalFocus(focus: ActiveFocus, action: "Started" | "Completed", date: string) {
  const [rounds, sessions] = await Promise.all([listRounds(), db.practiceSessions.toArray()]);
  const { baseline, recent, title } = evaluateGoal(focus.goalId, rounds, sessions, date);
  await createJournalEntry({
    kind: "goal", date, title: `Focus: ${title}`, tags: ["focus", focus.goalId],
    body: [
      `${action} focus.`,
      describeMeasure("Baseline", baseline),
      describeMeasure("Recent", recent),
      ...(focus.target === null ? [] : [`Target: ${displayValue(focus.target, recent.unit)}.`])
    ].join("\n")
  });
}

function updateFocus(update: (state: FocusState, date: string) => boolean | Promise<boolean>, journal = false) {
  const tables = journal ? [db.settings, db.journalEntries, db.rounds, db.aggregateRounds, db.practiceSessions] : [db.settings];
  return db.transaction("rw", tables, async () => {
    const date = new Date().toISOString();
    const state = await readFocusState();
    if (await update(state, date)) await writeJsonSetting(KEY, state, date);
    return state;
  });
}

export function selectFocus(goalId: GoalId, target: number | null = null): Promise<FocusState> {
  return updateFocus(async (state, date) => {
    validateTarget(goalId, target);
    if (state.active?.goalId === goalId) return false;
    archive(state, "changed", date);
    state.own = null;
    const focus = { goalId, startedAt: date, target, note: "" };
    state.active = focus;
    state.dismissedSuggestions = state.dismissedSuggestions.filter((id) => id !== goalId);
    await journalFocus(focus, "Started", date);
    return true;
  }, true);
}

export function customizeFocus(patch: Partial<Pick<ActiveFocus, "target" | "note">>): Promise<FocusState> {
  return updateFocus((state) => {
    if (!state.active || (patch.target === undefined && patch.note === undefined)) return false;
    if (patch.target !== undefined) {
      validateTarget(state.active.goalId, patch.target);
      state.active.target = patch.target;
    }
    if (patch.note !== undefined) state.active.note = patch.note;
    return true;
  });
}

export function completeFocus(): Promise<FocusState> {
  return updateFocus(async (state, date) => {
    if (!state.active) return false;
    await journalFocus(state.active, "Completed", date);
    archive(state, "completed", date);
    return true;
  }, true);
}

export function dismissFocus(): Promise<FocusState> {
  return updateFocus((state, date) => {
    if (!state.active) return false;
    const { goalId } = state.active;
    if (!state.dismissedSuggestions.includes(goalId)) state.dismissedSuggestions.push(goalId);
    archive(state, "dismissed", date);
    return true;
  });
}

export function changeFocus(goalId: GoalId): Promise<FocusState> {
  return selectFocus(goalId);
}

/** Hide a recommendation without starting anything; the next one takes its place. */
export function dismissSuggestion(goalId: GoalId): Promise<FocusState> {
  return updateFocus((state) => {
    if (state.dismissedSuggestions.includes(goalId)) return false;
    state.dismissedSuggestions.push(goalId);
    return true;
  });
}

export function restoreSuggestions(): Promise<FocusState> {
  return updateFocus((state) => {
    if (!state.dismissedSuggestions.length) return false;
    state.dismissedSuggestions = [];
    return true;
  });
}

/** Replace any active focus with one the golfer wrote. */
export function setOwnFocus(title: string, note = ""): Promise<FocusState> {
  return updateFocus((state, date) => {
    const trimmed = title.trim().slice(0, 80);
    if (!trimmed) throw new RangeError("Name your focus.");
    archive(state, "changed", date);
    state.own = { title: trimmed, note: note.trim().slice(0, 280), startedAt: date };
    return true;
  });
}

export function endOwnFocus(): Promise<FocusState> {
  return updateFocus((state) => {
    if (!state.own) return false;
    state.own = null;
    return true;
  });
}

export function setPracticeContext(practice: PracticeContext): Promise<FocusState> {
  return updateFocus((state) => {
    if (!isPracticeContext(practice)) throw new RangeError("Choose practice time and places.");
    state.practice = { minutes: practice.minutes, facilities: [...practice.facilities] };
    return true;
  });
}
