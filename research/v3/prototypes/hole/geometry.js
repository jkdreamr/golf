const YARD_METRES = 0.9144;
const METRES_PER_MICRODEGREE = Math.PI * 6_371_008.8 / 180e6;
const sub = ([x, y], [a, b]) => [x - a, y - b];
const dot = ([x, y], [a, b]) => x * a + y * b;
const dist = (a, b) => Math.hypot(...sub(a, b));
const yd = metres => Math.round(metres / YARD_METRES);

function segmentDistance(p, a, b) {
  const ab = sub(b, a);
  const weight = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
  return dist(p, [a[0] + ab[0] * weight, a[1] + ab[1] * weight]);
}

function lineDistance(p, line) {
  return Math.min(...line.slice(1).map((b, i) => segmentDistance(p, line[i], b)));
}

function centroid(points) {
  let twice = 0, x = 0, y = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1], [c, d] = points[i];
    const cross = a * d - c * b;
    twice += cross;
    x += (a + c) * cross;
    y += (b + d) * cross;
  }
  return twice ? [x / (3 * twice), y / (3 * twice)] : points[0];
}

function inside(p, [first, ...rest]) {
  let prev = first, enclosed = false;
  for (const current of rest) {
    const [x, y] = prev, [a, b] = current;
    if ((y > p[1]) !== (b > p[1]) && p[0] < (a - x) * (p[1] - y) / (b - y) + x) enclosed = !enclosed;
    prev = current;
  }
  return enclosed;
}

export function holeModel(data, number) {
  const lng = METRES_PER_MICRODEGREE * Math.cos(data.latitude * Math.PI / 180);
  const local = ([x, y]) => [x * lng, y * METRES_PER_MICRODEGREE];
  const lines = data.holes.map(([n, par, points]) => ({ n, par, points: points.map(local) }));
  const line = lines.find(item => item.n === number);
  const tee = line.points[0], pin = line.points.at(-1);
  const span = dist(tee, pin);
  const along = sub(pin, tee).map(x => x / span);
  const across = [along[1], -along[0]];
  const rotate = point => [dot(sub(point, tee), across), -dot(sub(point, tee), along)];
  const layers = data.surfaces.map(([type, rings]) => {
    const polygons = rings.map(ring => ring.map(local));
    const first = polygons[0];
    const centre = centroid(first);
    const proximity = type === 'green' ? dist(centre, pin) : lineDistance(centre, line.points);
    return { type, polygons, first, centre, proximity };
  });
  const green = layers.filter(layer => layer.type === 'green' && layer.proximity < 42)
    .sort((a, b) => Number(inside(pin, b.first)) - Number(inside(pin, a.first)) || a.proximity - b.proximity)[0];
  const shown = layers.filter(layer => {
    if (layer === green) return true;
    if (layer.type === 'water') return layer.first.some(p => lineDistance(p, line.points) < 55);
    if (layer.type === 'green') return layer.proximity < 65;
    if (layer.type === 'tee') return dist(layer.centre, tee) < 72;
    return layer.proximity < 54 || layer.first.some(p => lineDistance(p, line.points) < 15);
  });
  const bend = line.points.map(rotate);
  const scale = Math.min(412 / span, 1.5, 206 / Math.max(78, ...bend.map(([x]) => Math.abs(x))));
  const project = p => {
    const [x, y] = rotate(p);
    return [Math.round((240 + x * scale) * 10) / 10, Math.round((265 + (y + span / 2) * scale) * 10) / 10];
  };
  const path = (points, close = false) => 'M' + points.map(p => project(p).join(' ')).join('L') + (close ? 'Z' : '');
  const surfaces = shown.map(({ type, polygons }) => ({ type, d: polygons.map(p => path(p, true)).join('') }));
  const carries = shown
    .filter(s => ['bunker', 'water'].includes(s.type) && s.proximity <= 42 && dot(sub(s.centre, tee), along) > 30)
    .sort((a, b) => a.proximity - b.proximity).slice(0, 3)
    .sort((a, b) => dist(a.centre, tee) - dist(b.centre, tee))
    .map((s, i) => ({ number: i + 1, label: s.type === 'water' ? 'Water' : 'Bunker',
      yards: yd(Math.max(...s.polygons.flat().map(p => dist(tee, p)))), xy: project(s.centre) }));
  const edgeDistances = green?.first.map(p => dist(p, tee));
  return {
    par: line.par, length: yd(line.points.slice(1).reduce((acc, p, i) => acc + dist(p, line.points[i]), 0)),
    distances: green ? [yd(Math.min(...edgeDistances)), yd(dist(tee, green.centre)), yd(Math.max(...edgeDistances))] : [null, null, null],
    route: path(line.points), tee: project(tee), target: project(pin), surfaces, carries,
    scale: scale * YARD_METRES * 50,
    north: Math.atan2(across[1], along[1]) * 180 / Math.PI,
    neighbors: lines.filter(l => l.n !== number && l.points.some(p => lineDistance(p, line.points) < 160)).map(l => path(l.points))
  };
}
