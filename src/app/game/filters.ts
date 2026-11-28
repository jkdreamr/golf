export type MetricId = "scoring" | "fir" | "gir" | "scrambling" | "putts" | "penalties" | string;
export type RangeId = "5r" | "20r" | "1y" | "all";
export const defaultFilters = { course: "", tee: "", classification: "", length: "", from: "", through: "" };
export type GameFilters = typeof defaultFilters & { metric: MetricId; range: RangeId };
export const defaultGameFilters: GameFilters = { ...defaultFilters, metric: "scoring", range: "all" };
