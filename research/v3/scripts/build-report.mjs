import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const study = resolve(root, 'research/v3');
const source = resolve(root, 'docs/v3');
const hole = resolve(study, 'prototypes/hole');
const repo = 'https://github.com/jkdreamr/golf/blob/';
const geo = await readFile(resolve(hole, 'public/data/stanford.json'), 'utf8');
const encode = (bytes, mime) => 'data:' + mime + ';base64,' + Buffer.from(bytes).toString('base64');
const attribute = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

function replace(text, search, replacement) {
  if (text.replace(search, () => replacement) === text) throw new Error('Missing replacement: ' + search);
  return text.replace(search, () => replacement);
}

const { output } = await build({
  root: hole,
  configFile: false,
  base: './',
  publicDir: false,
  build: { write: false, modulePreload: false },
  plugins: [{
    name: 'offline-report-adapter',
    enforce: 'pre',
    transform(code, id) {
      if (id === resolve(hole, 'main.js')) {
        for (const [from, to] of [
          ["const params = new URLSearchParams(location.search);\nconst printView = params.has('print');", 'const printView = false;'],
          ["Number.parseInt(params.get('hole'), 10) || 1", '7'],
          [/  const res = await fetch[^]*?  const data = await res\.json\(\);/, '  const data = ' + geo + ';'],
          [/    history\.replaceState.*\n/, ''],
          [/  \$\('print-link'\)\.href.*\n  \$\('brand'\)\.href.*;/, "  $('match-warning').hidden = number !== 1;"],
          ["$('print-link').hidden = printView;", "$('print-link').hidden = true;"],
          ["$('print').hidden = !printView;", "$('print').hidden = false;"],
        ]) code = replace(code, from, to);
        return code;
      }
      if (id === resolve(hole, '../theme.js')) {
        code = replace(code, "  const current = () => localStorage.getItem('pin-v3-theme')", '  let selected;\n  const current = () => selected');
        return replace(code, "localStorage.setItem('pin-v3-theme', current() === 'dark' ? 'light' : 'dark');", "selected = current() === 'dark' ? 'light' : 'dark';");
      }
    },
  }],
});
const js = output.find(f => f.type === 'chunk' && f.isEntry).code;
const css = output.find(f => f.fileName.endsWith('.css')).source;
let viewer = output.find(f => f.fileName === 'index.html').source;
viewer = replace(viewer, /<script type="module"[^>]*src="[^"]+"[^>]*><\/script>/, '');
viewer = replace(viewer, /<link rel="stylesheet"[^>]+>/, '');
viewer = viewer.replace(/[ \t]+$/gm, '');
viewer = replace(viewer, '</head>', '<style>' + css + [
  ':root{--map:#f2f2f7;--map-ink:#1c1c1e}',
  ':root[data-theme=dark]{--map:#1c1c1e;--map-ink:#f5f5f7}',
  '.contours,#map rect{display:none}',
  '.sitebar{padding-inline:16px}',
  '.map-frame{height:clamp(510px,61vw,690px)}',
  '@media(max-width:760px){.map-frame{height:min(108vw,470px);min-height:330px}}',
  '@media print{.map-frame{height:190mm;min-height:0}}',
].join('') + '</style></head>');
viewer = replace(viewer, '<span>Not Elevation</span>', '<span>Map Estimate</span>');
viewer = replace(viewer, 'href="https://www.openstreetmap.org/copyright"', 'href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener"');
viewer = replace(viewer, '<p class="credit">OSM estimates', '<p class="credit" id="match-warning" hidden>Hole 1 Green Match Unverified.</p><p class="credit">OSM estimates');
viewer = replace(viewer, '</body>', '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') +
  '\nnew ResizeObserver(() => parent.postMessage({yardageHeight: Math.ceil(document.body.getBoundingClientRect().height)}, "*")).observe(document.body);' +
  '</script></body>');

const md = await readFile(resolve(source, 'REPORT.md'), 'utf8');
const rendered = execFileSync('python3', ['-c', 'import mistune,sys; print(mistune.create_markdown(plugins=["table"])(sys.stdin.read()))'], { input: md, encoding: 'utf8' });
const csv = encode(await readFile(resolve(study, 'coverage.csv')), 'text/csv');
const linked = rendered.replace(/href="([^"]+)"/g, (match, href) => {
  if (/^https?:\/\//.test(href)) return match;
  const path = relative(root, resolve(source, href.split('#')[0]));
  if (path === 'research/v3/coverage.csv') return 'href="' + csv + '" download="coverage.csv"';
  if (path === 'research/v3/REPORT.html') return 'href="#yardage-book"';
  const rev = /^(docs\/v3\/|research\/v3\/)/.test(path) ? 'devin/pin-v3-study' : 'e42409b7560efa50685ebe900a5c574e52e71d10';
  return 'href="' + repo + rev + '/' + path + (href.includes('#') ? '#' + href.split('#')[1] : '') + '"';
}).replaceAll('<table>', '<div class="table-wrap" role="region" tabindex="0" aria-label="Report Table"><table>')
  .replaceAll('</table>', '</table></div>');

const photos = [
  ['Course Catalog', 'screenshots/catalog-webkit-1440-light.png', 'Bay Area catalog with a search result and course details.'],
  ['Print View', 'screenshots/print-webkit-390-light.png', 'Printable Stanford hole diagram and green estimates.'],
  ['V2 Essential Scoring', 'v2-critique/390-02-essential-hole-before.png', 'V2 mobile scoring with optional stats alongside score and putts.'],
];
const gallery = photos.map(([label, path, alt]) => {
  const image = execFileSync('convert', [resolve(study, path), '-resize', '980x950>', '-strip', '-quality', '85', 'webp:-']);
  return '<figure><img width="450" src="' + encode(image, 'image/webp') + '" alt="' + attribute(alt) + '"><figcaption>' + label + '</figcaption></figure>';
}).join('');
const demo = [
  '<section id="yardage-book" aria-labelledby="viewer-title">',
  '<h2 id="viewer-title">Try The Yardage Book</h2>',
  '<p>Choose a Stanford hole. Zoom in and drag to explore. Distances are map estimates.</p>',
  '<iframe id="viewer" title="Interactive Stanford Yardage Book" sandbox="allow-scripts allow-modals allow-popups allow-popups-to-escape-sandbox" srcdoc="' + attribute(viewer) + '"></iframe>',
  '<p><a href="' + encode(geo, 'application/json') + '" download="stanford.json">Download Stanford Geometry</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a></p>',
  '<div class="gallery">' + gallery + '</div>',
  '</section>',
].join('\n');
const body = linked
  .replace('<h2>Coverage Results</h2>', '<h2 id="coverage">Coverage Results</h2>')
  .replace('<h2>Proposed Architecture</h2>', '<h2 id="architecture">Proposed Architecture</h2>')
  .replace('<h2>Priorities And Effort</h2>', '<h2 id="priorities">Priorities And Effort</h2>')
  .replace('<h2>Cost And Quota</h2>', '<h2 id="cost">Cost And Quota</h2>')
  .replace('<h2>Prototypes</h2>', demo + '<h2>Prototypes</h2>');

const html = [
  '<!doctype html><html lang="en"><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<title>Pin V3 Feasibility Study</title>',
  '<style>',
  ':root{color-scheme:light dark;--page:#fff;--group:#f2f2f7;--ink:#1c1c1e;--muted:#51515a;--line:#d9d9e0;--link:#0059b3;font:100%/1.56 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}',
  '@media(prefers-color-scheme:dark){:root{--page:#000;--group:#1c1c1e;--ink:#f5f5f7;--muted:#b7b7bf;--line:#363638;--link:#95bfff}}',
  '*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--ink)}',
  'header{border-bottom:1px solid var(--line)}nav,main{max-width:1120px;margin:auto;padding-inline:clamp(16px,4vw,44px)}',
  'nav{display:flex;gap:4px 16px;flex-wrap:wrap}nav a{display:inline-flex;align-items:center;min-height:44px;color:var(--ink);font-weight:600}',
  'main{padding-block:clamp(26px,5vw,66px)}h1,h2,h3{line-height:1.10;letter-spacing:-.035em}h1{font-size:clamp(2.2rem,6vw,4.5rem);margin:0 0 24px;max-width:16ch}h2{font-size:clamp(1.55rem,3.5vw,2.35rem);margin:56px 0 16px}h3{font-size:1.22rem;margin:27px 0 10px}',
  'p,li{max-width:78ch}p{margin:0 0 15px}li+li{margin-top:6px}main>p:first-of-type{font-size:1.2rem}',
  'a{color:var(--link);text-underline-offset:.16em}code{overflow-wrap:anywhere}',
  '.table-wrap{overflow:auto;border:1px solid var(--line);border-radius:14px;margin:16px 0 24px}',
  'table{width:100%;min-width:34rem;border-collapse:collapse;text-align:left;font-size:.92rem}th,td{padding:11px 13px;vertical-align:top}th{background:var(--group)}td{border-top:1px solid var(--line)}',
  'iframe{width:100%;height:680px;border:1px solid var(--line);border-radius:16px;display:block;margin:16px 0;background:var(--page)}',
  '.gallery{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:24px}.gallery figure{margin:0;background:var(--group);border-radius:14px;overflow:hidden}',
  '.gallery img{display:block;width:100%;height:260px;object-fit:contain;object-position:center top}.gallery figcaption{padding:9px 12px;font-weight:600}',
  '@media(max-width:620px){.gallery{grid-template-columns:minmax(0,1fr)}.gallery img{height:auto;max-height:460px}iframe{height:1040px}}',
  ':focus-visible{outline:2px solid var(--link);outline-offset:2px}',
  '</style><body>',
  '<header><nav aria-label="Report Sections"><a href="#coverage">Coverage</a><a href="#architecture">Architecture</a><a href="#yardage-book">Yardage Book</a><a href="#priorities">Priorities</a><a href="#cost">Cost</a></nav></header>',
  '<main>' + body + '</main>',
  '<script>const viewer=document.querySelector("#viewer");addEventListener("message",e=>{if(e.source!==viewer.contentWindow)return;const h=e.data?.yardageHeight;if(Number.isInteger(h)&&h>=300&&h<=1600)viewer.style.height=(h+2)+"px"});</script>',
  '</body></html>',
].join('\n');
const destination = resolve(study, 'REPORT.html');
await writeFile(destination, html);
console.log('REPORT.html: ' + Buffer.byteLength(html) + ' bytes');
