import type { Round } from "../domain/types";

export function hidesUnfinishedTournamentStats(round: Round) {
  return round.status === "in-progress" && (round.classification === "tournament" || round.tournamentMode);
}
