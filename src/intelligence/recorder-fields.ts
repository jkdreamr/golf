/**
 * Recorder field registration.
 *
 * The recorder asks for `resolveRecorderFields(round, approved)` (or the `useRecorderFields`
 * hook) instead of reading `round.templateFields` directly. Features that want a temporary
 * per-hole measurement register a provider; the built-in provider adds every scorecard
 * change the golfer approved in Focus. The recorder shows fields in More; values are
 * stored in `hole.customValues[field.id]`.
 *
 *   const off = registerRecorderFieldProvider("my-feature", ({ round }) => [...]);
 *   off(); // unregister
 */
import type { Round, StatField } from "../domain/types";
import type { TemplateChangeRequest } from "./adaptive";

export interface RecorderField {
  field: StatField;
  /** "template" for the round's own fields; otherwise the registering provider id. */
  source: string;
}

export interface RecorderFieldContext {
  round: Pick<Round, "templateFields" | "tournamentMode" | "status">;
  approved: readonly TemplateChangeRequest[];
}

export type RecorderFieldProvider = (context: RecorderFieldContext) => readonly Omit<RecorderField, "source">[];

const providers = new Map<string, RecorderFieldProvider>();

export function registerRecorderFieldProvider(id: string, provider: RecorderFieldProvider): () => void {
  if (id === "template") throw new RangeError("\"template\" is reserved.");
  providers.set(id, provider);
  return () => { if (providers.get(id) === provider) providers.delete(id); };
}

/** Template fields first, then provider fields in registration order; the first definition of an id wins. */
export function resolveRecorderFields(round: RecorderFieldContext["round"], approved: readonly TemplateChangeRequest[] = []): RecorderField[] {
  const resolved = new Map<string, RecorderField>(round.templateFields.map((field) => [field.id, { field, source: "template" }]));
  for (const [source, provider] of providers) {
    for (const entry of provider({ round, approved })) {
      if (resolved.has(entry.field.id)) continue;
      resolved.set(entry.field.id, { ...entry, field: structuredClone(entry.field), source });
    }
  }
  return [...resolved.values()];
}

/** Focus measurements the golfer approved. Suppressed in tournament mode with the rest of Focus. */
export const FOCUS_PROVIDER = "focus";

registerRecorderFieldProvider(FOCUS_PROVIDER, ({ round, approved }) => round.tournamentMode ? [] : approved
  .filter((request) => request.status === "approved" && request.kind === "add-temporary-field")
  .map(({ field }) => ({ field })));
