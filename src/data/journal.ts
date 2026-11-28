import type { JournalEntry, JournalKind } from "../domain/types";
import { db } from "./database";

export async function createJournalEntry(input: {
  kind: JournalKind;
  date: string;
  title: string;
  body: string;
  tags?: string[];
}): Promise<JournalEntry> {
  const now = new Date().toISOString();
  const entry: JournalEntry = {
    id: crypto.randomUUID(),
    kind: input.kind,
    date: input.date,
    title: input.title.trim(),
    body: input.body.trim(),
    roundId: null,
    practiceSessionId: null,
    tags: input.tags ?? [],
    createdAt: now,
    updatedAt: now
  };
  await db.journalEntries.add(entry);
  return entry;
}

export async function deleteJournalEntry(entryId: string): Promise<void> {
  await db.journalEntries.delete(entryId);
}
