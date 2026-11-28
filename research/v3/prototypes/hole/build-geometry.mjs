import { writeFile } from 'node:fs/promises';
import { overpass, license, sampleName } from '../catalog/build-catalog.mjs';

export const bounds = '37.413,-122.197,37.432,-122.170';
const golf = '["golf"~"^(tee|green|fairway|bunker|water_hazard|lateral_water_hazard)$"]';
const water = '["natural"="water"]';
export const geometryQuery = `[out:json][timeout:25];(way["golf"="hole"](${bounds});way${golf}(${bounds});way${water}(${bounds}););out geom;`;
export const relationQuery = `[out:json][timeout:25];(rel${golf}(${bounds});rel${water}(${bounds});nwr["leisure"="golf_course"]["name"](${bounds}););out geom;`;

const toPoint = ({ lat, lon }) => [Math.round((lon + 122.184) * 1e6), Math.round((lat - 37.422) * 1e6)];
const kinds = { water_hazard: 'water', lateral_water_hazard: 'water' };

function rings(members) {
  const result = [];
  for (const role of ['outer', 'inner']) {
    const parts = members.filter(m => m.role === role && m.geometry?.length)
      .map(m => m.geometry.map(toPoint));
    const equal = (a, b) => a[0] === b[0] && a[1] === b[1];
    while (parts.length) {
      const ring = parts.shift();
      while (!equal(ring[0], ring.at(-1))) {
        const i = parts.findIndex(p => equal(ring.at(-1), p[0]) || equal(ring.at(-1), p.at(-1)));
        if (i < 0) break;
        const [part] = parts.splice(i, 1);
        if (!equal(ring.at(-1), part[0])) part.reverse();
        ring.push(...part.slice(1));
      }
      if (ring.length >= 4 && equal(ring[0], ring.at(-1))) result.push(ring);
    }
  }
  return result;
}

const ways = await overpass(geometryQuery, process.argv[2]);
const relations = await overpass(relationQuery, process.argv[3]);
const course = relations.elements.find(e => e.tags?.name === sampleName);
if (!course) throw new Error('Course boundary missing');
const holes = [], surfaces = [];
for (const e of [...ways.elements, ...relations.elements]) {
  const kind = kinds[e.tags?.golf] || e.tags?.golf || (e.tags?.natural === 'water' ? 'water' : null);
  if (!kind) continue;
  if (kind === 'hole') {
    const n = Number(e.tags.ref);
    if (Number.isInteger(n) && n >= 1 && n <= 18) holes.push([n, Number(e.tags.par) || null, e.geometry.map(toPoint)]);
  } else {
    const polygons = e.type === 'relation' ? rings(e.members) : e.geometry ? [e.geometry.map(toPoint)] : [];
    if (polygons.length) surfaces.push([kind, polygons]);
  }
}
holes.sort((a, b) => a[0] - b[0]);
if (holes.length !== 18 || holes.some(([n], i) => n !== i + 1)) throw new Error('Expected holes 1–18 once each');
const data = {
  name: course.tags.name, source: `https://www.openstreetmap.org/${course.type}/${course.id}`,
  timestamp: ways.osm3s.timestamp_osm_base, license, latitude: 37.422, holes, surfaces
};
await writeFile(new URL('./public/data/stanford.json', import.meta.url), JSON.stringify(data) + '\n');
console.log(`${holes.length} holes; ${surfaces.length} surfaces`);
