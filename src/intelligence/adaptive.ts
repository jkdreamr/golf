import { db } from "../data/database";
import type { Round, StatField } from "../domain/types";
import { APPROACH_DISTANCE, FIRST_PUTT_DISTANCE, PENALTY_TYPE, playedHoles, roundFacts } from "./facts";
import { isGoalId } from "./focus-store";
import type { GoalEvaluation, GoalId } from "./goals";
import { isDateString, isObject, readJsonSetting, writeJsonSetting } from "./settings-json";

const KEY = "pin.scorecard-requests";
const DEFAULT_REVIEW_ROUNDS = 5;

export interface TemplateChangeRequest {
  id: string;
  kind: "add-temporary-field" | "retire-field";
  field: StatField;
  reason: string;
  goalId: GoalId;
  status: "proposed" | "approved" | "declined" | "retired";
  createdAt: string;
  decidedAt: string | null;
  retireAfterRounds: number;
}

const REQUEST_FIELDS = {
  "three-putts": { id: FIRST_PUTT_DISTANCE, label: "First putt distance", kind: "number", unit: "ft", min: 0, max: 120, choices: [] },
  greens: { id: APPROACH_DISTANCE, label: "Approach distance", kind: "number", unit: "yd", min: 0, max: 350, choices: [] },
  penalties: { id: PENALTY_TYPE, label: "Penalty type", kind: "category", unit: "", min: null, max: null, choices: ["Water", "Out of bounds", "Unplayable", "Other"] }
} satisfies Partial<Record<GoalId, StatField>>;

function fieldAlreadyRecorded(rounds: readonly Round[], fieldId: string): boolean {
  return rounds.some((round) => round.templateFields.some(({ id }) => id === fieldId) || (!round.aggregate
    && round.holes.some((hole) => hole.played && hole.customValues[fieldId] != null && hole.customValues[fieldId] !== "")));
}

export function suggestScorecardField(
  goalEval: GoalEvaluation,
  rounds: readonly Round[],
  existingRequests: readonly TemplateChangeRequest[],
  now = new Date()
): TemplateChangeRequest | null {
  const goalId = goalEval.id;
  if (goalId !== "three-putts" && goalId !== "penalties" && goalId !== "greens") return null;
  const field = REQUEST_FIELDS[goalId];
  if (existingRequests.some((request) => request.field.id === field.id || request.status === "proposed" || request.status === "approved")
    || fieldAlreadyRecorded(rounds, field.id)) return null;
  const holes = playedHoles(roundFacts(rounds));
  const recurringHoles = holes.filter((hole) => goalId === "three-putts" ? hole.putts !== null && hole.putts >= 3
    : goalId === "greens" ? hole.gir === false : hole.penalties !== null && hole.penalties > 0).length;
  if (recurringHoles < 2) return null;
  return {
    id: `focus-stat-${field.id}`, kind: "add-temporary-field", field: structuredClone(field), goalId,
    status: "proposed", createdAt: now.toISOString(), decidedAt: null, retireAfterRounds: DEFAULT_REVIEW_ROUNDS,
    reason: goalId === "three-putts"
      ? `${recurringHoles} recorded holes had three or more putts. First putt distance can show whether those putts tend to start farther from the cup.`
      : goalId === "greens"
        ? `${recurringHoles} recorded holes missed the green. Approach distance can show which distances miss most.`
        : `${recurringHoles} recorded holes had a penalty. Tracking the type can show which penalties repeat.`
  };
}

export function shouldRetire(request: TemplateChangeRequest, rounds: readonly Round[]): boolean {
  if (request.status !== "approved" || request.decidedAt === null) return false;
  const approvedAt = Date.parse(request.decidedAt);
  const completed = new Set(rounds.flatMap((round) =>
    round.status === "complete" && round.completedAt !== null && Date.parse(round.completedAt) > approvedAt ? [round.id] : []
  ));
  return completed.size >= request.retireAfterRounds;
}

function isBound(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value));
}

function isField(value: unknown): value is StatField {
  return isObject(value)
    && [value.id, value.label, value.unit].every((part) => typeof part === "string")
    && ["number", "boolean", "category", "rating", "text"].some((kind) => kind === value.kind)
    && Array.isArray(value.choices) && value.choices.every((part) => typeof part === "string")
    && isBound(value.min) && isBound(value.max);
}

function isRequest(value: unknown): value is TemplateChangeRequest {
  if (!isObject(value) || typeof value.id !== "string" || !isField(value.field) || typeof value.reason !== "string"
    || !isGoalId(value.goalId) || !isDateString(value.createdAt)
    || typeof value.retireAfterRounds !== "number" || !Number.isInteger(value.retireAfterRounds) || value.retireAfterRounds < 1) return false;
  if (value.status === "proposed") return value.kind === "add-temporary-field" && value.decidedAt === null;
  if (!isDateString(value.decidedAt)) return false;
  return value.status === "retired" ? value.kind === "retire-field"
    : (value.status === "approved" || value.status === "declined") && value.kind === "add-temporary-field";
}

export async function readScorecardRequests(): Promise<TemplateChangeRequest[]> {
  const stored = await readJsonSetting(KEY);
  return Array.isArray(stored) ? stored.filter(isRequest) : [];
}

export function saveScorecardRequest(request: TemplateChangeRequest): Promise<TemplateChangeRequest | null> {
  return db.transaction("rw", db.settings, async () => {
    if (!isRequest(request) || request.status !== "proposed") return null;
    const stored = await readScorecardRequests();
    if (stored.some((item) => item.id === request.id || item.field.id === request.field.id
      || item.status === "proposed" || item.status === "approved")) return null;
    await writeJsonSetting(KEY, [...stored, request], request.createdAt);
    return request;
  });
}

function decide(id: string, from: TemplateChangeRequest["status"], status: "approved" | "declined" | "retired"): Promise<TemplateChangeRequest | null> {
  return db.transaction("rw", db.settings, async () => {
    const stored = await readScorecardRequests();
    const index = stored.findIndex((item) => item.id === id && item.status === from);
    if (index < 0) return null;
    if (from === "retired" && stored.some(({ status }) => status === "approved" || status === "proposed")) return null;
    const decidedAt = new Date().toISOString();
    const request: TemplateChangeRequest = { ...stored[index], status, decidedAt, kind: status === "retired" ? "retire-field" : "add-temporary-field" };
    stored[index] = request;
    await writeJsonSetting(KEY, stored, decidedAt);
    return request;
  });
}

export function approveScorecardRequest(id: string) { return decide(id, "proposed", "approved"); }
export function declineScorecardRequest(id: string) { return decide(id, "proposed", "declined"); }
export function retireScorecardRequest(id: string) { return decide(id, "approved", "retired"); }
export function reactivateScorecardRequest(id: string) { return decide(id, "retired", "approved"); }

export async function activeTemporaryFields(): Promise<StatField[]> {
  return (await readScorecardRequests()).filter((request) => request.status === "approved").map(({ field }) => field);
}
