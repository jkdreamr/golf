// USGS 3DEP elevations in metres, sampled over Pebble Beach No. 7.
// Bounds (west, south, east, north): -121.94125, 36.56086, -121.9397, 36.56265.
const elevations = [
  [1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.3, 2.4, 8.4, 16.6, 19.0, 19.8, 20.2],
  [1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.2, 1.3, 2.1, 5.4, 11.1, 18.1, 19.5, 20.0, 20.5],
  [1.1, 1.1, 1.1, 1.1, 1.3, 1.8, 3.8, 6.9, 9.9, 13.9, 17.4, 19.4, 20.0, 20.3, 20.8],
  [1.1, 1.1, 1.1, 1.2, 3.6, 8.7, 13.3, 16.6, 18.0, 19.0, 19.7, 20.3, 20.5, 20.7, 20.9],
  [1.1, 1.1, 1.1, 1.3, 4.3, 10.7, 16.9, 18.4, 19.2, 20.3, 20.8, 20.9, 20.9, 20.9, 20.8],
  [1.1, 1.1, 1.1, 1.2, 1.7, 5.7, 14.5, 17.6, 19.0, 20.7, 21.2, 21.1, 20.8, 20.6, 20.5],
  [1.1, 1.1, 1.1, 1.2, 1.7, 5.6, 13.4, 16.5, 18.1, 20.0, 20.8, 20.7, 20.4, 20.1, 19.7],
  [1.1, 1.1, 1.1, 1.2, 1.8, 5.8, 12.7, 14.8, 16.4, 18.4, 19.5, 19.8, 19.6, 19.2, 18.5],
  [1.1, 1.1, 1.1, 1.1, 1.4, 4.1, 10.1, 12.8, 14.3, 16.2, 17.7, 18.6, 18.6, 17.8, 16.8],
  [1.1, 1.1, 1.1, 1.1, 1.2, 2.4, 6.6, 10.4, 11.9, 13.4, 14.9, 15.9, 16.0, 15.2, 14.3],
  [1.1, 1.1, 1.1, 1.1, 1.2, 1.5, 4.5, 8.7, 9.9, 10.9, 12.1, 12.8, 12.8, 12.3, 12.0],
  [1.1, 1.1, 1.1, 1.1, 1.1, 1.7, 4.9, 8.7, 9.7, 9.6, 10.3, 11.0, 10.8, 10.6, 10.3],
  [1.1, 1.1, 1.1, 1.1, 1.2, 2.4, 6.2, 9.2, 9.8, 9.7, 9.6, 9.1, 8.9, 8.2, 6.3],
  [1.1, 1.1, 1.1, 1.1, 1.2, 2.4, 6.0, 8.8, 9.5, 9.3, 7.8, 4.8, 3.8, 3.0, 2.0],
  [1.1, 1.1, 1.1, 1.1, 1.2, 1.9, 4.0, 5.9, 6.8, 6.2, 3.6, 1.5, 1.2, 1.2, 1.2],
  [1.1, 1.1, 1.1, 1.1, 1.2, 1.4, 2.0, 2.6, 3.2, 2.8, 1.5, 1.2, 1.1, 1.1, 1.1],
  [1.1, 1.1, 1.1, 1.1, 1.1, 1.2, 1.2, 1.6, 1.8, 1.6, 1.2, 1.1, 1.1, 1.1, 1.1],
];

type Sample = readonly [x: number, y: number, height: number];
type Point = readonly [x: number, y: number];
const xy = ([x, y]: Point) => x.toFixed(2) + "," + y.toFixed(2);

function traceTriangle(vertices: readonly Sample[], level: number): Point[] {
  return vertices.flatMap(([x, y, z], i) => {
    const [nextX, nextY, nextZ] = vertices[(i + 1) % vertices.length];
    if ((z < level) === (nextZ < level)) return [];
    const t = (level - z) / (nextZ - z);
    return [[x + (nextX - x) * t, y + (nextY - y) * t] as const];
  });
}

function drawContours(segments: readonly Point[][]) {
  const neighbors = new Map<string, Point[]>();
  function connect(a: Point, b: Point) {
    const id = xy(a);
    const adjacent = neighbors.get(id);
    if (adjacent) adjacent.push(b);
    else neighbors.set(id, [b]);
  }
  for (const [a, b] of segments) {
    connect(a, b);
    connect(b, a);
  }
  const endpoints = [...neighbors.keys()].sort((a, b) => neighbors.get(a)!.length - neighbors.get(b)!.length);
  const seen = new Set<string>();
  const paths: string[] = [];
  for (const start of endpoints) {
    if (seen.has(start)) continue;
    const line: Point[] = [start.split(",").map(Number) as [number, number]];
    let key = start;
    while (!seen.has(key)) {
      seen.add(key);
      const next = neighbors.get(key)?.find((point) => !seen.has(xy(point)));
      if (!next) break;
      line.push(next);
      key = xy(next);
    }
    if (line.length < 2) continue;
    const closed = line.length > 2 && neighbors.get(key)?.some((point) => xy(point) === start);
    if (closed) line.push(line[0]);
    const mid = ([x, y]: Point, [a, b]: Point) => xy([(x + a) / 2, (y + b) / 2]);
    paths.push("M" + xy(line[0]) + line.slice(1, -1).map((point, i) => "Q" + xy(point) + " " + mid(point, line[i + 2])).join("") + "L" + xy(line.at(-1)!) + (closed ? "Z" : ""));
  }
  return paths.join("");
}

export const relief = Array.from({ length: 27 }, (_, i) => {
  const level = 1.51 + i * .7;
  const segments: Point[][] = [];
  for (let y = 0; y < elevations.length - 1; y++) {
    for (let x = 0; x < elevations[y].length - 1; x++) {
      const a = [x * 60, y * 60, elevations[y][x]] as const;
      const b = [(x + 1) * 60, y * 60, elevations[y][x + 1]] as const;
      const c = [x * 60, (y + 1) * 60, elevations[y + 1][x]] as const;
      const d = [(x + 1) * 60, (y + 1) * 60, elevations[y + 1][x + 1]] as const;
      for (const triangle of [[a, b, c], [b, c, d]]) {
        const edge = traceTriangle(triangle, level);
        if (edge.length === 2) segments.push(edge);
      }
    }
  }
  return { level, path: drawContours(segments) };
});
