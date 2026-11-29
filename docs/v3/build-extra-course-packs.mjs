import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const geometry = execFileSync("git", ["show", "origin/devin/pin-v3-study:research/v3/prototypes/hole/geometry.js"], { cwd: root });
const { holeModel } = await import("data:text/javascript;base64," + geometry.toString("base64"));
const kinds = { fairway: "fairway", green: "green", bunker: "bunker", tee: "tee", water_hazard: "water", lateral_water_hazard: "water" };
const argv = process.argv.slice(2);
if (!argv.length || argv.length % 3) throw new Error("Pass triples: OSM type-id, expected hole count, Overpass JSON");

for (let i = 0; i < argv.length; i += 3) {
  const [id, count, file] = argv.slice(i, i + 3);
  if (!/^(way|relation)-\d+$/.test(id) || !["9", "18"].includes(count)) throw new Error("Invalid course identity or count");
  const raw = JSON.parse(await readFile(file, "utf8"));
  const elements = raw.elements.filter(({ geometry }) => Array.isArray(geometry) && geometry.length > 1);
  const routes = elements.filter(({ tags }) => tags?.golf === "hole");
  const latitude = routes.reduce((sum, item) => sum + item.geometry[0].lat, 0) / routes.length;
  const longitude = routes.reduce((sum, item) => sum + item.geometry[0].lon, 0) / routes.length;
  const coordinate = ({ lat, lon }) => [Math.round((lon - longitude) * 1e6), Math.round((lat - latitude) * 1e6)];
  const holes = routes.map(({ tags, geometry }) => {
    const par = Number(tags.par);
    return [Number(tags.ref), Number.isInteger(par) && par >= 3 && par <= 6 ? par : null, geometry.map(coordinate)];
  }).sort(([a], [b]) => a - b);
  if (holes.length !== Number(count) || holes.some(([number, , points], index) =>
    number !== index + 1 || String(points[0]) === String(points.at(-1)))) throw new Error("Incomplete or ambiguous hole routes: " + id);

  const surfaces = elements.flatMap(({ tags, geometry }) => {
    const type = kinds[tags?.golf] ?? (tags?.natural === "water" ? "water" : tags?.natural === "wood" ? "wood" : null);
    if (!type || geometry.length < 4) return [];
    const ring = geometry.map(coordinate);
    return String(ring[0]) === String(ring.at(-1)) ? [[type, [ring]]] : [];
  });
  const openStreetMapUrl = "https://www.openstreetmap.org/" + id.replace("-", "/");
  const pack = {
    id, version: 4, source: openStreetMapUrl, timestamp: raw.osm3s.timestamp_osm_base, contextSource: openStreetMapUrl,
    license: "ODbL-1.0",
    holes: holes.map(([number]) => {
      const model = holeModel({ holes, surfaces, latitude, longitude }, number);
      const boundary = elements.find((element) => element.id === Number(id.split("-")[1]) && element.tags?.leisure === "golf_course");
      const ring = boundary?.geometry.map(coordinate);
      if (ring?.length && String(ring[0]) === String(ring.at(-1))) {
        const [[x0, y0], [x1, y1]] = [holes[number - 1][2][0], holes[number - 1][2].at(-1)];
        const lng = Math.cos(latitude * Math.PI / 180);
        const dx = (x1 - x0) * lng, dy = y1 - y0;
        const scale = (Math.PI * 6_371_008.8 / 180e6) * model.scale / (50 * .9144 * Math.hypot(dx, dy));
        const path = ring.map(([lon, lat]) => {
          const x = (lon - x0) * lng, y = lat - y0;
          return [model.tee[0] + (x * dy - y * dx) * scale, model.tee[1] - (x * dx + y * dy) * scale]
            .map((value) => Math.round(value * 10) / 10).join(" ");
        });
        model.surfaces.unshift({ type: "course", d: "M" + path.join("L") + "Z" });
      }
      return { ...model, number };
    }),
  };
  await writeFile(new URL(`../../public/course-data/v4/${id}.json`, import.meta.url), JSON.stringify(pack) + "\n");
  console.log(`${id}: ${holes.length} holes, ${surfaces.length} mapped surfaces`);
}
