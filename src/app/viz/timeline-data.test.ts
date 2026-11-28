import { describe, expect, it } from "vitest";
import { dateEvents, eventLane, eventScore, eventType, fitWindow, flagLabel, monthTicks, nearestEvent, recentRoundAverage, windowSpan } from "./timeline-data";

const open = () => undefined;

describe("Timeline data", () => {
  it("sorts valid dates and preserves explicit even par, unknown scores, and journal subtypes", () => {
    const rows = dateEvents([
      { key: "lesson", kind: "journal", journalKind: "lesson", date: "2026-05-01", title: "Short game lesson", open },
      { key: "even", kind: "round", scoreToPar: 0, date: "2026-04-01", title: "Even par", open },
      { key: "unknown", kind: "round", date: "2026-04-01", title: "Unknown par", open },
      { key: "bad", kind: "practice", date: "invalid", title: "Practice", open }
    ]);
    expect(rows.map(({ key }) => key)).toEqual(["even", "unknown", "lesson"]);
    expect(rows.map(eventScore)).toEqual([0, null, null]);
    expect(rows.map(eventLane)).toEqual(["round", "round", "journal"]);
    expect(rows.map(eventType)).toEqual(["round", "round", "lesson"]);
    expect(nearestEvent(rows, rows[0].time, "unknown")?.key).toBe("unknown");
    expect(nearestEvent([], rows[0].time)).toBeUndefined();
  });

  it("clamps the brush at both ends and handles short or empty activity", () => {
    const history = { start: 10, end: 50 };
    expect(fitWindow(history, 20, 99)).toEqual({ start: 30, end: 50 });
    expect(fitWindow(history, 20, -1)).toEqual({ start: 10, end: 30 });
    expect(fitWindow(history, 60, 30)).toEqual(history);
    expect(dateEvents([])).toEqual([]);
  });

  it("averages only the last five recorded rounds through the cursor", () => {
    const rows = dateEvents([null, 24, 0, 4, 8, null, 12, 16, 30].map((scoreToPar, i) => ({
      key: String(i), kind: "round", date: `2026-04-0${i + 1}`, title: "Round", scoreToPar, open
    })));
    expect(recentRoundAverage(rows, rows[0])).toBeNull();
    expect(recentRoundAverage(rows, rows[2])).toEqual({ mean: 12, count: 2 });
    expect(recentRoundAverage(rows, rows[7])).toEqual({ mean: 8, count: 5 });
  });

  it("uses calendar months and limits flag labels to two words", () => {
    const end = new Date(2025, 7, 31).getTime();
    expect(end - windowSpan(end, 6)).toBe(new Date(2025, 1, 28).getTime());
    const start = new Date(2026, 0, 15).getTime();
    expect(monthTicks({ start, end: new Date(2026, 3, 1).getTime() }, 400).map((tick) =>
      new Date(tick).getMonth())).toEqual([1, 2, 3]);
    expect(flagLabel("Commit to the landing spot")).toBe("Commit to…");
  });
});
