import type { CourseMemoryLayout } from "./data";

export function memoryScale(values: readonly (number | null)[]) {
  const measured = values.flatMap((value) => value === null ? [] : [value]);
  const low = Math.min(0, ...measured), high = Math.max(0, ...measured);
  const y = (value: number) => high === low ? 51 : 19 + 61 * (high - value) / (high - low);
  return { y, seam: y(0) };
}

export function memoryGlyph(par: number | null, yards: number | null, longest: number) {
  const knownPar = par !== null && Number.isFinite(par) && par > 0;
  const measured = yards !== null && Number.isFinite(yards) && yards > 0 && longest > 0;
  return {
    width: measured ? 20 * yards / longest : knownPar ? Math.min(20, 4 * par - 4) : 10,
    knownPar
  };
}

export function memoryVisits(recorded: CourseMemoryLayout["holes"][number]["recorded"], usePar: boolean) {
  const visits = recorded.map(({ hole, round }) => ({ round, value: hole.score! - (usePar ? hole.par! : 0) }));
  const recent = [...visits].sort((a, b) => Date.parse(b.round.startedAt) - Date.parse(a.round.startedAt)).slice(0, 12);
  return {
    recent,
    best: visits.length ? Math.min(...visits.map(({ value }) => value)) : null,
    worst: visits.length ? Math.max(...visits.map(({ value }) => value)) : null
  };
}
