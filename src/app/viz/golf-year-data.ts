import type { JournalEntry, PracticeSession, Round } from "../../domain/types";

export const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dayMs = 86_400_000;
const turn = Math.PI * 2;

function calendar(value: string) {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  if (!Number.isFinite(date.getTime())) return null;
  const year = date.getFullYear(), month = date.getMonth();
  const day = Date.UTC(year, month, date.getDate()) / dayMs;
  const first = Date.UTC(year, 0, 1) / dayMs;
  const days = Date.UTC(year + 1, 0, 1) / dayMs - first;
  return { year, month, day, angle: (day - first + .5) / days * turn };
}

export const golfYearForDate = (value: string) => calendar(value)?.year;

const measured = (value: number | null): value is number => value !== null && Number.isFinite(value);

export function roundFacts(round: Round) {
  if (round.aggregate) {
    const { strokes, par, holesPlayed } = round.aggregate;
    const score = holesPlayed === round.holeCount && measured(strokes) ? strokes : null;
    return { score, scored: measured(strokes) ? holesPlayed : 0, toPar: score !== null && measured(par) ? score - par : null };
  }
  const scored = round.holes.filter(({ played, score }) => played && measured(score));
  const score = scored.length === round.holeCount ? scored.reduce((sum, hole) => sum + hole.score!, 0) : null;
  return { score, scored: scored.length, toPar: score !== null && scored.every(({ par }) => measured(par))
    ? score - scored.reduce((sum, hole) => sum + hole.par!, 0) : null };
}

type RecordBase = { id: string; date: string; title: string; day: number; angle: number };
export type YearRecord = RecordBase & (
  | ({ kind: "round"; holes: number } & ReturnType<typeof roundFacts>)
  | { kind: "practice" | "lesson" | "equipment" }
);
export type YearMonth = { records: YearRecord[]; rounds: number; practice: number; holes: number };

export function golfYears(rounds: Round[], sessions: PracticeSession[], entries: readonly JournalEntry[]) {
  const years = new Map<number, YearMonth[]>();
  function record(value: string) {
    const date = calendar(value);
    if (!date) return;
    let year = years.get(date.year);
    if (!year) {
      year = months.map(() => ({ records: [], rounds: 0, practice: 0, holes: 0 }));
      years.set(date.year, year);
    }
    return { row: year[date.month], position: { day: date.day, angle: date.angle } };
  }
  for (const round of rounds) {
    if (round.status !== "complete") continue;
    const item = { id: round.id, date: round.startedAt, title: round.courseName, kind: "round" as const };
    const target = record(item.date);
    if (!target) continue;
    const facts = roundFacts(round);
    target.row.rounds++;
    target.row.holes += facts.scored;
    target.row.records.push({ ...item, ...target.position, ...facts, holes: round.holeCount });
  }
  for (const session of sessions) {
    if (!session.completedAt) continue;
    const item = { id: session.id, date: session.startedAt, title: session.routineName, kind: "practice" as const };
    const target = record(item.date);
    if (!target) continue;
    target.row.practice++;
    target.row.records.push({ ...item, ...target.position });
  }
  for (const entry of entries) {
    if (entry.kind !== "lesson" && entry.kind !== "equipment") continue;
    const item = { id: entry.id, date: entry.date, title: entry.title, kind: entry.kind };
    const target = record(item.date);
    if (target) target.row.records.push({ ...item, ...target.position });
  }
  return years;
}

export function monthAngle(year: number, month: number) {
  const first = Date.UTC(year, 0, 1);
  return (Date.UTC(year, month, 1) - first) / (Date.UTC(year + 1, 0, 1) - first) * turn;
}

export function roundBand(toPar: number | null) {
  if (toPar === null) return 0;
  return toPar < 0 ? 5 : toPar <= 3 ? 4 : toPar <= 9 ? 3 : toPar <= 17 ? 2 : 1;
}

export function yearHighlights(rows: readonly YearMonth[]) {
  const records = rows.flatMap(({ records }) => records);
  const scored = records.filter((item): item is Extract<YearRecord, { kind: "round" }> & { score: number } =>
    item.kind === "round" && item.score !== null);
  const best = scored.sort((a, b) => b.holes - a.holes || a.score - b.score || a.day - b.day)[0];
  const busiest = rows.reduce((best, row, i) => row.records.length > (rows[best]?.records.length ?? 0) ? i : best, -1);
  const weeks = [...new Set(records.filter(({ kind }) => kind === "practice").map(({ day }) => Math.floor((day + 3) / 7)))].sort((a, b) => a - b);
  let streak = 0, longest = 0;
  for (const [i, week] of weeks.entries()) {
    streak = week === weeks[i - 1] + 1 ? streak + 1 : 1;
    longest = Math.max(longest, streak);
  }
  return { best, busiest, longest };
}
