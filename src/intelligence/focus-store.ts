import { db } from "../data/database";
import { createJournalEntry } from "../data/journal";
import { listRounds } from "../data/rounds";
import { evaluateGoal, GOALS, type GoalId } from "./goals";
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

export interface FocusState {
  version: 1;
  active: ActiveFocus | null;
  history: FocusHistoryEntry[];
  dismissedSuggestions: GoalId[];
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
    return { version: 1, active: null, history: [], dismissedSuggestions: [] };
  }
  return { version: 1, active: stored.active, history: stored.history, dismissedSuggestions: stored.dismissedSuggestions };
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
