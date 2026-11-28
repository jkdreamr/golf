import type { Round } from "./types";

export function hidesUnfinishedTournamentStats(round: Round) {
  return round.status === "in-progress" && (round.classification === "tournament" || round.tournamentMode);
}
