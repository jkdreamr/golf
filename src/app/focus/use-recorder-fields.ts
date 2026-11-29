import { useLiveQuery } from "dexie-react-hooks";
import type { Round } from "../../domain/types";
import { readScorecardRequests } from "../../intelligence/adaptive";
import { resolveRecorderFields, type RecorderField } from "../../intelligence/recorder-fields";

/** Live recorder fields for a round: template fields plus approved Focus measurements. */
export function useRecorderFields(round: Pick<Round, "templateFields" | "tournamentMode" | "status">): RecorderField[] {
  const approved = useLiveQuery(readScorecardRequests, []) ?? [];
  return resolveRecorderFields(round, approved);
}
