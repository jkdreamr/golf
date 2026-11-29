import Dexie, { type Table } from "dexie";

export type CatalogCourse = {
  id: string;
  name: string;
  location: string;
  mapped?: boolean;
  verified?: boolean;
  holeCount?: 9 | 18;
  region?: string;
  sourceId?: string;
  distinction?: string;
};
export type CatalogRegion = { id: string; name: string; courses: number; scorecards: number };
export type CatalogTee = {
  id: string;
  name: string;
  pars: (number | null)[];
  yardages: number[];
  ratings: { audience: string; rating: number | null; slope: number | null }[];
};
export type VerifiedScorecard = { source: string; tees: CatalogTee[] };
export type HoleMap = {
  number: number;
  par: number | null;
  distances: [number | null, number | null, number | null];
  route: string;
  tee: [number, number];
  target: [number, number];
  surfaces: { type: string; d: string }[];
  carries: { number: number; label: string; yards: number; xy: [number, number] }[];
  neighbors: string[];
  north: number;
  scale: number;
  length: number;
};
const packVersion = 4;
export type CoursePack = { id: string; version: typeof packVersion; source: string; timestamp: string; contextSource: string; license: "ODbL-1.0"; holes: HoleMap[] };
export type SavedCoursePack = { id: string; pack: CoursePack; bytes: number };
type CatalogIndex = { license: "ODbL-1.0"; timestamp: string; regions: CatalogRegion[]; mapped: CatalogCourse[]; local: CatalogCourse[] };
type CourseShard = { courses: CatalogCourse[] };
type ScorecardShard = { scorecards: Record<string, VerifiedScorecard> };

class CourseData extends Dexie {
  packs!: Table<SavedCoursePack, string>;
  constructor() {
    super("pin-course-data");
    this.version(1).stores({ packs: "&id" });
  }
}

export const courseData = new CourseData();
const folder = `/course-data/v${packVersion}/`;
export const osmCopyright = "https://www.openstreetmap.org/copyright";
export const yardageHub = "https://lukeheide.com/sports/yardage-hub";
export const courseAsset = (id: string) => folder + encodeURIComponent(id) + ".json";

async function load<T>(path: string) {
  const response = await fetch(path);
  if (!response.ok) throw new Error("Course data unavailable");
  const text = await response.text();
  return { data: JSON.parse(text) as T, bytes: new TextEncoder().encode(text).byteLength };
}

const assets = new Map<string, Promise<unknown>>();

function catalogAsset<T>(path: string): Promise<T> {
  const cached = assets.get(path);
  if (cached) return cached as Promise<T>;
  const pending = load<T>(path).then(({ data }) => data).catch((error) => {
    assets.delete(path);
    throw error;
  });
  assets.set(path, pending);
  return pending;
}

export const getCatalogIndex = () => catalogAsset<CatalogIndex>(courseAsset("manifest"));

export async function getCatalog() {
  return (await getCatalogIndex()).mapped;
}

function regionAsset(index: CatalogIndex, region: string, scorecards = false) {
  return `${folder}catalog/${encodeURIComponent(index.timestamp)}/${encodeURIComponent(region)}${scorecards ? "-scorecards" : ""}.json`;
}

export async function getRegionalCatalog(index: CatalogIndex, region: CatalogRegion) {
  const { courses } = await catalogAsset<CourseShard>(regionAsset(index, region.id));
  return courses;
}

export async function getVerifiedScorecard(course: CatalogCourse) {
  if (!course.verified) return;
  const index = await getCatalogIndex();
  const region = index.regions.find(({ id, scorecards }) => id === course.region && scorecards > 0);
  if (!region) return;
  const { scorecards } = await catalogAsset<ScorecardShard>(regionAsset(index, region.id, true));
  return scorecards[course.id];
}

export async function getCoursePack(id: string): Promise<SavedCoursePack> {
  const saved = await courseData.packs.get(id).catch(() => undefined);
  if (saved?.pack.version === packVersion) return saved;
  const { data, bytes } = await load<CoursePack>(courseAsset(id));
  if (data.id !== id || data.version !== packVersion || data.license !== "ODbL-1.0" || ![9, 18].includes(data.holes?.length)
    || data.holes.some((hole, i) => hole.number !== i + 1)) throw new Error("Course map unavailable");
  const asset = { id, pack: data, bytes };
  if (saved) await saveCoursePack(asset).catch(() => undefined);
  return asset;
}

export const saveCoursePack = (data: SavedCoursePack) => courseData.packs.put(data);
export const removeCoursePack = (id: string) => courseData.packs.delete(id);

const normalize = (text: string) => text.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function searchCourses(courses: CatalogCourse[], query: string, regions: CatalogRegion[] = []) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return courses.filter(({ mapped }) => mapped);
  const regionNames = new Map(regions.map(({ id, name }) => [id, name]));
  const phrase = terms.join(" ");
  const rank = (name: string) => name === phrase ? 2 : Number(name.startsWith(phrase));
  return courses.flatMap((course) => {
    const name = normalize(course.name);
    const words = new Set([name, normalize(course.location), normalize(regionNames.get(course.region ?? "") ?? "")].join(" ").split(" "));
    return terms.every((term) => [...words].some((word) => word.startsWith(term))) ? [{ course, rank: rank(name) }] : [];
  }).sort((a, b) => b.rank - a.rank || a.course.name.localeCompare(b.course.name) || a.course.location.localeCompare(b.course.location))
    .map(({ course }) => course);
}

export function catalogLayouts(count?: 9 | 18): ["front" | "back" | "full", string][] {
  if (count === 9) return [["front", "9 holes"]];
  if (count === 18) return [["front", "Front nine"], ["back", "Back nine"], ["full", "18 holes"]];
  return [["front", "9 holes"], ["full", "18 holes"]];
}

export function scorecardPars(pack: CoursePack | undefined, holes: 9 | 18) {
  return Array.from({ length: holes }, (_, index) => pack?.holes[index]?.par ?? null);
}
