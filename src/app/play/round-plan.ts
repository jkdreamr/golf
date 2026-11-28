import type { Round } from "../../domain/types";

export type Layout = "full" | "front" | "back" | "partial";
export type RoundPlan = { layout: Layout; start: number; cursor: number; limit?: number };

const planKey = (id: string) => "pin.play.plan." + id;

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
  try {
    const plan: RoundPlan | null = JSON.parse(localStorage.getItem(planKey(round.id)) ?? "null");
    if (!plan || !["full", "front", "back", "partial"].includes(plan.layout)) return fallback;
    const order = holeOrder(round.holes.length, plan);
    if (!order.includes(plan.start) || !order.includes(plan.cursor)) return fallback;
    return plan;
  } catch {
    return fallback;
  }
}

export function writePlan(id: string, plan: RoundPlan): void {
  try { localStorage.setItem(planKey(id), JSON.stringify(plan)); }
  catch { /* Round data is still saved in IndexedDB. */ }
}
