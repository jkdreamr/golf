import type { RecordingPlan, Round } from "../../domain/types";

export type Layout = RecordingPlan["layout"];
export type RoundPlan = RecordingPlan;

const planKey = (id: string) => "pin.play.plan." + id;
const pendingCursorKey = (id: string) => "pin.play.pending-cursor." + id;
type PendingCursor = { cursor: number; token: string };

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
  const pending = round.status === "in-progress" ? readPendingCursor(round.id) : null;
  return pending && holeOrder(round.holes.length, plan).includes(pending.cursor)
    ? { ...plan, cursor: pending.cursor }
    : plan;
}
