import { db } from "./database";
import { defaultPreferences } from "./schema";
import type { Preferences } from "../domain/types";

export async function getPreferences(): Promise<Preferences> {
  return await db.preferences.get("player") ?? structuredClone(defaultPreferences);
}

export async function updatePreferences(change: Partial<Omit<Preferences, "key">>): Promise<Preferences> {
  return db.transaction("rw", db.preferences, async () => {
    const next: Preferences = { ...await getPreferences(), ...change, key: "player" };
    await db.preferences.put(next);
    return next;
  });
}
