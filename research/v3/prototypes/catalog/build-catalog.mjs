import { mkdir, readFile, writeFile } from 'node:fs/promises';

export const sampleName = 'Stanford University Golf Course';
export const catalogQuery = '[out:json][timeout:25];nwr["leisure"="golf_course"]["name"](37.19,-122.60,37.99,-121.78);out center 34;rel(3570691);out center;';
export const endpoint = 'https://maps.mail.ru/osm/tools/overpass/api/interpreter';
export const license = 'https://www.openstreetmap.org/copyright';
export const courseId = ({ type, id }) => `${type}-${id}`;

export async function overpass(query, snapshot) {
  if (snapshot) return JSON.parse(await readFile(snapshot, 'utf8'));
  const url = new URL(process.env.OVERPASS_URL || endpoint);
  url.searchParams.set('data', query);
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Pin V3 research (github.com/jkdreamr/golf)' },
    signal: AbortSignal.timeout(50_000)
  });
  if (!res.ok) throw new Error(`Overpass HTTP ${res.status}; try again later`);
  return res.json();
}

async function build() {
  const catalog = await overpass(catalogQuery, process.argv[2]);
  const sample = process.argv[3] && JSON.parse(await readFile(process.argv[3], 'utf8'));
  const extra = sample?.elements.find(e => e.tags?.name === sampleName);
  const all = new Map(catalog.elements.map(e => [courseId(e), e]));
  if (extra) all.set(courseId(extra), extra);
  const groups = new Map();
  const output = new URL('./public/data/', import.meta.url);
  const write = (file, data) => writeFile(new URL(file, output), JSON.stringify(data) + '\n');
  await mkdir(new URL('courses/', output), { recursive: true });
  for (const e of all.values()) {
    const { lat, lon } = e.center || e.bounds && {
      lat: (e.bounds.minlat + e.bounds.maxlat) / 2,
      lon: (e.bounds.minlon + e.bounds.maxlon) / 2
    } || e;
    if (!e.tags?.name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const id = courseId(e);
    const group = `us-${Math.floor(lat * 2)}-${Math.floor(lon * 2)}`;
    const location = e.tags['addr:city'] || 'Bay Area';
    const book = id === 'relation-3570691';
    const detail = {
      id, name: e.tags.name, location,
      lat: +lat.toFixed(5), lon: +lon.toFixed(5),
      holes: /^\d+$/.test(e.tags.holes || '') ? Number(e.tags.holes) : book ? 18 : null,
      book, source: `https://www.openstreetmap.org/${e.type}/${e.id}`
    };
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push([id, detail.name, detail.location, detail.book ? 1 : 0]);
    await write(`courses/${id}.json`, detail);
  }
  for (const [group, rows] of groups) await write(`${group}.json`, rows);
  await write('manifest.json', {
    version: 1, source: '© OpenStreetMap contributors', license,
    timestamp: catalog.osm3s.timestamp_osm_base,
    shards: [...groups.keys()].sort(), count: [...groups.values()].flat().length,
  });
}

if (process.argv[1] && new URL(`file://${process.argv[1]}`).href === import.meta.url) await build();
