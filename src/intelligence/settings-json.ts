import { db } from "../data/database";

export async function readJsonSetting(key: string): Promise<unknown> {
  const row = await db.settings.get(key);
  if (typeof row?.value !== "string") return null;
  try {
    return JSON.parse(row.value);
  } catch {
    return null;
  }
}

export function writeJsonSetting(key: string, value: unknown, updatedAt: string) {
  return db.settings.put({ key, value: JSON.stringify(value), updatedAt });
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isDateString(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
