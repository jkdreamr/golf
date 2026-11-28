import Dexie, { type Table } from "dexie";

export type CatalogCourse = { id: string; name: string; location: string; mapped?: boolean };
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
type CourseShard = { license: "ODbL-1.0"; timestamp: string; courses: CatalogCourse[] };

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
export const courseAsset = (id: string) => folder + encodeURIComponent(id) + ".json";

async function load<T>(id: string) {
  const response = await fetch(courseAsset(id));
  if (!response.ok) throw new Error("Course data unavailable");
  const text = await response.text();
  return { data: JSON.parse(text) as T, bytes: new TextEncoder().encode(text).byteLength };
}

export async function getCatalog() {
  return (await load<CourseShard>("bay-area")).data.courses;
}

export async function getCoursePack(id: string): Promise<SavedCoursePack> {
  const saved = await courseData.packs.get(id).catch(() => undefined);
  if (saved?.pack.version === packVersion) return saved;
  const { data, bytes } = await load<CoursePack>(id);
  if (data.id !== id || data.version !== packVersion || data.license !== "ODbL-1.0" || ![9, 18].includes(data.holes?.length)
    || data.holes.some((hole, i) => hole.number !== i + 1)) throw new Error("Course map unavailable");
  const asset = { id, pack: data, bytes };
  if (saved) await saveCoursePack(asset).catch(() => undefined);
  return asset;
}

export const saveCoursePack = (data: SavedCoursePack) => courseData.packs.put(data);
export const removeCoursePack = (id: string) => courseData.packs.delete(id);

const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

export function searchCourses(courses: CatalogCourse[], query: string) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return courses.filter(({ mapped }) => mapped);
  return courses.filter(({ name, location }) => terms.every((term) => normalize(name + " " + location).includes(term)))
    .sort((a, b) => Number(normalize(b.name).startsWith(terms.join(" "))) - Number(normalize(a.name).startsWith(terms.join(" "))));
}

export function scorecardPars(pack: CoursePack | undefined, holes: 9 | 18) {
  return Array.from({ length: holes }, (_, index) => pack?.holes[index]?.par ?? null);
}
