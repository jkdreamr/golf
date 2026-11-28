export interface EvidenceRef {
  kind: "hole" | "round" | "practice-attempt";
  id: string;
  roundId?: string;
  sessionId?: string;
  holeNumber?: number;
  date: string;
  label: string;
}

export type Provenance = "hole-record" | "aggregate-round" | "practice";

export interface EvidenceSample {
  n: number;
  eligible: number;
  evidence: EvidenceRef[];
  provenance: Provenance[];
  comparability: string;
}

export interface Measure extends EvidenceSample {
  value: number | null;
  unit: string;
}

export interface Sufficiency {
  sufficient: boolean;
  required: number;
  observed: number;
  reason: string;
}

export interface Observation {
  total: number;
  n: number;
  eligible: number;
  evidence: EvidenceRef;
  provenance: Provenance;
}

export function outcome(value: number | null, evidence: EvidenceRef, provenance: Provenance): Observation {
  return { total: value ?? 0, n: value === null ? 0 : 1, eligible: 1, evidence, provenance };
}

export function measure(observations: readonly Observation[], unit: string, comparability: string): Measure {
  let n = 0;
  let eligible = 0;
  let total = 0;
  const provenance = new Set<Provenance>();
  for (const observation of observations) {
    n += observation.n;
    eligible += observation.eligible;
    total += observation.total;
    provenance.add(observation.provenance);
  }
  return { value: n ? total / n : null, n, eligible, unit, comparability, provenance: [...provenance], evidence: observations.map(({ evidence }) => evidence) };
}

export function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function nonnegativeNumber(value: unknown): number | null {
  const number = finiteNumber(value);
  return number !== null && number >= 0 ? number : null;
}

export function compareRecords(a: Pick<EvidenceRef, "date" | "id">, b: Pick<EvidenceRef, "date" | "id">): number {
  return Date.parse(a.date) - Date.parse(b.date) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
