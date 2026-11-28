import type { JournalKind } from "../../domain/types";

type JournalSubtype = Exclude<JournalKind, "round" | "practice">;
export interface TimelineEvent {
  key: string;
  kind: JournalKind | "journal";
  title: string;
  date: string;
  scoreToPar?: number | null;
  journalKind?: JournalSubtype;
  open: () => void;
}

export type DatedEvent = TimelineEvent & { time: number };
export type TimeWindow = { start: number; end: number };
export const day = 86_400_000;

export const activityNames: Record<TimelineEvent["kind"], string> = {
  round: "Rounds", practice: "Practice", journal: "Journal", lesson: "Lessons",
  equipment: "Equipment", note: "Notes", goal: "Goals", "swing-thought": "Swing thoughts"
};

export const eventType = (event: TimelineEvent) => event.kind === "journal" ? event.journalKind ?? "journal" : event.kind;
export const eventLane = (event: TimelineEvent) => event.kind === "round" ? "round" : event.kind === "practice" ? "practice" : "journal";
export const eventScore = (event: TimelineEvent) => event.kind === "round" && Number.isFinite(event.scoreToPar) ? event.scoreToPar! : null;
export const scoreText = (score: number) => score === 0 ? "E" : score > 0 ? `+${score}` : `−${Math.abs(score)}`;

export function recentRoundAverage(rows: readonly DatedEvent[], cursor: DatedEvent) {
  const scores = rows.slice(0, rows.indexOf(cursor) + 1).flatMap((event) => eventScore(event) ?? []).slice(-5);
  return scores.length ? { mean: scores.reduce((sum, score) => sum + score, 0) / scores.length, count: scores.length } : null;
}

export function dateEvents(events: readonly TimelineEvent[]) {
  return events.flatMap((event) => {
    const time = new Date(/^\d{4}-\d{2}-\d{2}$/.test(event.date) ? `${event.date}T00:00:00` : event.date).getTime();
    return Number.isFinite(time) ? [{ ...event, time }] : [];
  }).sort((a, b) => a.time - b.time);
}

export function nearestEvent(rows: readonly DatedEvent[], time: number, preferred?: string) {
  let best: DatedEvent | undefined;
  let distance = Infinity;
  for (const event of rows) {
    const delta = Math.abs(event.time - time);
    if (delta < distance || (delta === distance && event.key === preferred)) {
      best = event;
      distance = delta;
    }
  }
  return best;
}

export function windowSpan(end: number, months: number) {
  const date = new Date(end);
  const dayOfMonth = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() - months);
  date.setDate(Math.min(dayOfMonth, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  return end - date.getTime();
}

export function fitWindow(history: TimeWindow, span: number, start: number): TimeWindow {
  const width = Math.min(span, history.end - history.start);
  const min = Math.max(history.start, Math.min(history.end - width, start));
  return { start: min, end: min + width };
}

export function monthTicks({ start, end }: TimeWindow, width: number) {
  const date = new Date(start);
  date.setHours(0, 0, 0, 0);
  date.setDate(1);
  const stop = new Date(end);
  const count = (stop.getFullYear() - date.getFullYear()) * 12 + stop.getMonth() - date.getMonth() + 1;
  const stride = Math.max(1, Math.ceil(count / Math.max(1, Math.floor(width / 54))));
  const ticks: number[] = [];
  if (date.getTime() < start) date.setMonth(date.getMonth() + 1);
  while (date.getTime() <= end) {
    ticks.push(date.getTime());
    date.setMonth(date.getMonth() + stride);
  }
  return ticks;
}

export function flagLabel(title: string) {
  const words = title.trim().split(/\s+/);
  const first = words.slice(0, 2).join(" ");
  return first.length > 13 || words.length > 2 ? `${first.slice(0, 13).trimEnd()}…` : first;
}
