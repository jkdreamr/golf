import type { HoleRecord, RecordingPlan, Round } from "../../domain/types";
import { db } from "../../data/database";
import { applyHoleChanges, saveHole, updateRoundDetails } from "../../data/rounds";

export type Layout = RecordingPlan["layout"];
export type RoundPlan = RecordingPlan;
export type HolePatch = Partial<Omit<HoleRecord, "number">>;
export type PendingHoleUpdate = { index: number; patch: HolePatch };
export type PendingWrite = { token: string; updates: PendingHoleUpdate[]; cursor?: number };

const planKey = (id: string) => "pin.play.plan." + id;
const pendingCursorKey = (id: string) => "pin.play.pending-cursor." + id;
const pendingWritesPrefix = "pin.play.pending-writes.";
const pendingWritesKey = (id: string) => pendingWritesPrefix + id;
type PendingCursor = { cursor: number; token: string };

function readStorage(key: string): string | null {
  try {
    const local = localStorage.getItem(key);
    if (local !== null) return local;
  } catch {}
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {}
  try {
    sessionStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeStorage(key: string) {
  try { localStorage.removeItem(key); } catch {}
  try { sessionStorage.removeItem(key); } catch {}
}

export function readPendingWrites(id: string): PendingWrite[] {
  try {
    const parsed: unknown = JSON.parse(readStorage(pendingWritesKey(id)) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is PendingWrite =>
      typeof item === "object" && item !== null && typeof item.token === "string" && Array.isArray(item.updates));
  } catch {
    return [];
  }
}

export function rememberPendingWrite(id: string, updates: PendingHoleUpdate[], cursor?: number): PendingWrite {
  const entry: PendingWrite = { token: crypto.randomUUID(), updates, ...(cursor === undefined ? {} : { cursor }) };
  const existing = readPendingWrites(id);
  writeStorage(pendingWritesKey(id), JSON.stringify([...existing, entry]));
  return entry;
}

export function clearPendingWrites(id: string, tokens: readonly string[]) {
  if (!tokens.length) return;
  const done = new Set(tokens);
  const remaining = readPendingWrites(id).filter((entry) => !done.has(entry.token));
  if (remaining.length) writeStorage(pendingWritesKey(id), JSON.stringify(remaining));
  else removeStorage(pendingWritesKey(id));
}

export function applyPendingWrites(round: Round, writes: readonly PendingWrite[] = readPendingWrites(round.id)): Round {
  if (round.status !== "in-progress" || !writes.length) return round;
  let holes = round.holes;
  let changed = false;
  for (const write of writes) {
    for (const { index, patch } of write.updates) {
      if (index < 0 || index >= holes.length) continue;
      if (!changed) { holes = holes.slice(); changed = true; }
      holes[index] = applyHoleChanges(holes[index], patch);
    }
  }
  return changed ? { ...round, holes } : round;
}

export async function flushPendingWrites(id: string, basePlan?: RoundPlan): Promise<void> {
  const writes = readPendingWrites(id);
  if (!writes.length) return;
  await db.transaction("rw", db.rounds, async () => {
    const stored = await db.rounds.get(id);
    if (!stored || stored.status !== "in-progress") return;
    let cursor: number | undefined;
    for (const write of writes) {
      for (const { index, patch } of write.updates) {
        if (index >= 0 && index < stored.holes.length) await saveHole(id, index, patch);
      }
      if (write.cursor !== undefined) cursor = write.cursor;
    }
    if (cursor !== undefined) {
      const plan = basePlan ?? readPlan(stored);
      if (holeOrder(stored.holes.length, plan).includes(cursor)) {
        await updateRoundDetails(id, { recordingPlan: { ...plan, cursor } });
      }
    }
  });
  clearPendingWrites(id, writes.map((entry) => entry.token));
}

export async function flushAllPendingWrites(): Promise<void> {
  const ids = new Set<string>();
  for (const store of [() => localStorage, () => sessionStorage]) {
    try {
      const storage = store();
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(pendingWritesPrefix)) ids.add(key.slice(pendingWritesPrefix.length));
      }
    } catch {}
  }
  for (const id of ids) {
    try { await flushPendingWrites(id); } catch {}
  }
}

export function readPendingCursor(id: string): PendingCursor | null {
  try {
    return JSON.parse(sessionStorage.getItem(pendingCursorKey(id)) ?? "null");
  } catch {
    return null;
  }
}

export function rememberPendingCursor(id: string, cursor: number): PendingCursor {
  const pending = { cursor, token: crypto.randomUUID() };
  try {
    sessionStorage.setItem(pendingCursorKey(id), JSON.stringify(pending));
  } catch {}
  return pending;
}

export function clearPendingCursor(id: string, pending: PendingCursor) {
  try {
    if (readPendingCursor(id)?.token === pending.token) sessionStorage.removeItem(pendingCursorKey(id));
  } catch {}
}

export function holeOrder(count: number, { layout, start, limit }: Omit<RoundPlan, "cursor">): number[] {
  const first = layout === "back" ? 9 : 0;
  const last = layout === "front" ? Math.min(9, count) : count;
  const holes = Array.from({ length: Math.max(0, last - first) }, (_, i) => i + first);
  const offset = Math.max(0, holes.indexOf(start));
  const order = [...holes.slice(offset), ...holes.slice(0, offset)];
  return layout === "partial" && typeof limit === "number" && Number.isInteger(limit) && limit > 0
    ? order.slice(0, limit)
    : order;
}

export function readPlan(round: Round): RoundPlan {
  const layout = round.catalogLayout ?? (round.holeCount === 9 ? "front" : "full");
  const start = layout === "back" ? 9 : 0;
  const cursor = holeOrder(round.holes.length, { layout, start }).find((index) =>
    round.status === "complete" ? round.holes[index].played : !round.holes[index].played);
  const fallback: RoundPlan = {
    layout,
    start,
    cursor: cursor ?? start
  };
  let plan = fallback;
  try {
    const saved: RoundPlan | null = round.recordingPlan ?? JSON.parse(localStorage.getItem(planKey(round.id)) ?? "null");
    if (saved && ["full", "front", "back", "partial"].includes(saved.layout)) {
      const order = holeOrder(round.holes.length, saved);
      if (order.includes(saved.start) && order.includes(saved.cursor)) plan = saved;
    }
  } catch {}
  if (round.status !== "in-progress") return plan;
  const order = holeOrder(round.holes.length, plan);
  const pendingWriteCursor = [...readPendingWrites(round.id)].reverse().find((entry) => entry.cursor !== undefined)?.cursor;
  if (pendingWriteCursor !== undefined && order.includes(pendingWriteCursor)) {
    return { ...plan, cursor: pendingWriteCursor };
  }
  const pending = readPendingCursor(round.id);
  return pending && order.includes(pending.cursor)
    ? { ...plan, cursor: pending.cursor }
    : plan;
}
