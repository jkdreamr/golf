import '../base.css';
import './style.css';
import { installTheme } from '../theme.js';
import { holeModel } from './geometry.js';

installTheme();
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const printView = params.has('print');
if (printView) document.documentElement.dataset.print = '';
$('print').hidden = !printView;
$('print-link').hidden = printView;
$('print').onclick = () => window.print();
const map = $('map');
let number = Math.min(18, Math.max(1, Number.parseInt(params.get('hole'), 10) || 1));
let world, scaleBar, x = 0, y = 0, scale = 1;
const points = new Map();

function showCamera() {
  world?.setAttribute('transform', `translate(${x} ${y}) scale(${scale})`);
  if (scaleBar) {
    const yards = scale >= 2.8 ? 10 : scale >= 1.55 ? 25 : 50;
    scaleBar.querySelector('path').setAttribute('d', `M0 -4V0H${Number(scaleBar.dataset.width) * scale * yards / 50}v-4`);
    scaleBar.querySelector('text').textContent = `${yards} yd`;
  }
  $('minus').disabled = scale === 1;
  $('plus').disabled = scale === 4;
}

function zoom(factor, cx = 240, cy = 267.5, px = cx, py = cy) {
  const next = Math.min(4, Math.max(1, scale * factor));
  x = cx - (px - x) * next / scale;
  y = cy - (py - y) * next / scale;
  scale = next;
  if (scale === 1) x = y = 0;
  x = Math.min(480, Math.max(-480 * scale, x));
  y = Math.min(535, Math.max(-535 * scale, y));
  showCamera();
}
function reset() { x = y = 0; scale = 1; points.clear(); showCamera(); }
addEventListener('beforeprint', reset);
function svgPoint(evt) {
  return new DOMPoint(evt.clientX, evt.clientY).matrixTransform(map.getScreenCTM().inverse());
}
function pinch() {
  const [a, b] = [...points.values()];
  return b ? [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(a.x - b.x, a.y - b.y)] : [a.x, a.y, 1];
}

if (!printView) {
  $('plus').onclick = () => zoom(1.35);
  $('minus').onclick = () => zoom(1 / 1.35);
  $('reset').onclick = reset;
  map.addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey) || !world) return;
    e.preventDefault();
    const p = svgPoint(e);
    zoom(Math.exp(-e.deltaY / 260), p.x, p.y);
  }, { passive: false });
  map.addEventListener('pointerdown', e => {
    if (!world || points.size >= 2 || e.button !== 0) return;
    map.setPointerCapture(e.pointerId);
    points.set(e.pointerId, svgPoint(e));
  });
  map.addEventListener('pointermove', e => {
    if (!points.has(e.pointerId)) return;
    const [px, py, old] = pinch();
    points.set(e.pointerId, svgPoint(e));
    const [cx, cy, next] = pinch();
    zoom(old ? next / old : 1, cx, cy, px, py);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    map.addEventListener(event, e => points.delete(e.pointerId));
  }
}

function renderSvg(m) {
  const surfaceColors = { tee: 'var(--tee)', fairway: 'var(--fairway)', green: 'var(--green)', bunker: 'var(--sand)', water: 'var(--water)' };
  const layers = Object.keys(surfaceColors).map(kind => m.surfaces.filter(s => s.type === kind)
    .map(s => `<path class="surface ${kind}" d="${s.d}" fill="${surfaceColors[kind]}"/>`).join('')).join('');
  const lines = Array.from({ length: 32 }, (_, i) => {
    const h = i * 20 - 90;
    return `M-380 ${h+100}C-180 ${h+110} -45 ${h-96} 138 ${h-20}S310 ${h+108} 450 ${h+34}S664 ${h-44} 860 ${h+28}`;
  });
  map.innerHTML = `<defs>
    <pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="currentColor" opacity=".13"/></pattern>
    <linearGradient id="wash" x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="white" stop-opacity=".16"/><stop offset="1" stop-color="currentColor" stop-opacity=".045"/></linearGradient>
  </defs>
  <rect x="-1800" y="-900" width="4100" height="2600" fill="url(#grid)"/>
  <rect x="-450" y="0" width="1380" height="535" fill="url(#wash)"/>
  <g class="world">
    <g class="contours">${lines.map(d => `<path d="${d}"/>`).join('')}</g>
    <g class="surfaces">${layers}</g>
    <g class="routes">${m.neighbors.map(d => `<path d="${d}" opacity=".2"/>`).join('')}<path class="route-halo" d="${m.route}"/><path class="route" d="${m.route}"/></g>
    <g transform="translate(${m.tee.join(' ')})" class="tee-mark"><circle r="9"/><circle r="3"/><text text-anchor="middle" y="28">Tee</text></g>
    <g transform="translate(${m.target.join(' ')})" class="pin-mark"><circle r="13"/><path d="M-3 5V-7l10 3-10 3" fill="none"/></g>
    ${m.carries.map(item => `<g transform="translate(${item.xy.join(' ')})" class="hazard-mark"><circle r="9"/><text text-anchor="middle" y="3.8">${item.number}</text></g>`).join('')}
  </g>
  <g class="compass" transform="translate(36 41)"><circle r="22"/><path transform="rotate(${m.north})" d="M0-12 5 6 0 3-5 6Z"/><text text-anchor="middle" y="35">N</text></g>
  <g class="map-scale" data-width="${m.scale}" transform="translate(17 494)"><path/><text x="0" y="-8"></text></g>`;
  world = map.querySelector('.world');
  scaleBar = map.querySelector('.map-scale');
  map.setAttribute('aria-label', `Hole ${number} diagram from tee to green. Distance estimates are listed below.`);
  reset();
}

function render(data) {
  const m = holeModel(data, number);
  $('title').textContent = `Hole ${number}`;
  $('course').textContent = data.name;
  $('par').textContent = m.par ? `Par ${m.par}` : 'Par Unknown';
  $('length').textContent = `≈ ${m.length} yd Along Hole`;
  $('metrics').innerHTML = ['Front', 'Centre', 'Back'].map((label, i) =>
    `<div class="metric"><span>${label}</span><strong>${m.distances[i] ?? '—'}</strong></div>`).join('');
  $('carries').innerHTML = m.carries.length
    ? m.carries.map(h => `<li><span>${h.number}. ${h.label}</span><strong>≈ ${h.yards} yd</strong></li>`).join('')
    : '<li>No Nearby Mapped Hazards</li>';
  $('carry-note').hidden = !m.carries.length;
  $('previous').disabled = number === 1;
  $('next').disabled = number === 18;
  for (const button of $('holes').querySelectorAll('button')) button.setAttribute('aria-current', Number(button.textContent) === number);
  $('print-link').href = `?hole=${number}&print=1`;
  $('brand').href = `?hole=${number}`;
  renderSvg(m);
}
try {
  const res = await fetch('data/stanford.json');
  if (!res.ok) throw new Error('Course geometry unavailable');
  const data = await res.json();
  function select(n) {
    number = n;
    history.replaceState(null, '', `?hole=${n}`);
    render(data);
  }
  $('previous').onclick = () => select(number - 1);
  $('next').onclick = () => select(number + 1);
  for (const [n] of data.holes) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = n;
    button.setAttribute('aria-label', `Hole ${n}`);
    button.onclick = () => select(n);
    $('holes').append(button);
  }
  render(data);
} catch {
  $('error').textContent = 'Yardage Book Unavailable.';
}
