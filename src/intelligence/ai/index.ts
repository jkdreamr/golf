import { useLiveQuery } from "dexie-react-hooks";
import { ai, tournamentActive } from "./service";
import { readIntelligenceSettings } from "./storage";

export { ai, type AiResult, type TextOptions } from "./service";
export type { RecapRange } from "./evidence";
export type { JournalFilters } from "./search";
export { applyNoteDraft, type NoteDraft, type ApplyNoteInput } from "./note";

export function useIntelligence() {
  const settings = useLiveQuery(() => readIntelligenceSettings().catch(() => undefined), []);
  const tournament = useLiveQuery(() => tournamentActive().catch(() => true), []);
  return { ai, settings, paused: tournament !== false, enabled: settings?.enabled === true && tournament === false };
}
