import type { PracticeSession, Round } from "../../domain/types";
import { formatDate } from "../common";
import { routeHref } from "../shell/router";
import { DataTable } from "./instrument";

export function PracticeSources({ sessions, demo }: { sessions: Iterable<PracticeSession>; demo?: boolean }) {
  const sources = [...sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  if (demo || !sources.length) return null;
  return <DataTable title="Practice Sources" columns={["Session", "Date"]} rows={sources.map((session) => ({
    key: session.id, cells: [<a href={routeHref("journal", { session: session.id })}>{session.routineName}</a>, formatDate(session.startedAt)]
  }))} />;
}

export function RoundSources({ rounds, demo }: { rounds: readonly Round[]; demo?: boolean }) {
  const sources = [...rounds].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  if (!sources.length) return null;
  return <DataTable title="Source Rounds" columns={["Round", "Date"]} rows={sources.map((round) => ({
    key: round.id, cells: [<a href={routeHref(demo ? "demo" : "history", { round: round.id })}>{round.courseName}</a>, formatDate(round.startedAt)]
  }))} />;
}
