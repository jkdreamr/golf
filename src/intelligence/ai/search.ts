import type { JournalKind } from "../../domain/types";
import { object, nullable } from "./schema";

const kinds = ["round", "practice", "note", "lesson", "equipment", "swing-thought", "goal"] as const satisfies readonly JournalKind[];
export interface JournalFilters { kind: JournalKind | null; text: string; from: string | null; through: string | null }
export const searchSchema = object({
  kind: nullable({ type: "string", enum: kinds }), text: { type: "string" },
  from: nullable({ type: "string" }), through: nullable({ type: "string" })
});
export const maxQueryLength = 300;
export function dateKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}
export const validDate = (date: string | null) => date === null || /^\d{4}-\d{2}-\d{2}$/.test(date)
  && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
export function validFilters(value: JournalFilters) {
  return value.text.length <= maxQueryLength && validDate(value.from) && validDate(value.through)
    && !(value.from && value.through && value.from > value.through);
}

export function localSearch(query: string, now: Date): JournalFilters {
  let text = query.trim();
  let kind: JournalKind | null = null;
  const patterns: ReadonlyArray<[JournalKind, RegExp]> = [
    ["round", /\brounds?\b/i], ["practice", /\bpractice(?: sessions?)?\b/i], ["lesson", /\blessons?\b/i],
    ["equipment", /\bequipment\b/i], ["swing-thought", /\bswing thoughts?\b/i], ["goal", /\bgoals?\b/i], ["note", /\bnotes?\b/i]
  ];
  for (const [candidate, pattern] of patterns) {
    if (!pattern.test(text)) continue;
    kind = candidate;
    text = text.replace(pattern, "");
    break;
  }
  let from: string | null = null;
  let through: string | null = null;
  const day = new Date(now);
  if (/\blast (week|month)\b/i.test(text)) {
    through = dateKey(day);
    day.setDate(day.getDate() - (/\blast week\b/i.test(text) ? 6 : 29));
    from = dateKey(day);
    text = text.replace(/\blast (week|month)\b/i, "");
  } else if (/\b(today|yesterday)\b/i.test(text)) {
    if (/\byesterday\b/i.test(text)) day.setDate(day.getDate() - 1);
    from = through = dateKey(day);
    text = text.replace(/\b(today|yesterday)\b/i, "");
  }
  return { kind, text: text.trim().replace(/^(?:find|show)(?: me)?\b\s*/i, "").replace(/^(?:about|from|on)\b\s*|\b(?:about|from|on)\s*$/gi, "").trim(), from, through };
}
