import '../base.css';
import './style.css';
import { installTheme } from '../theme.js';
import { catalogAsset, storage } from './cache.js';
import { search } from './search.js';

installTheme();
const query = document.querySelector('#query');
const results = document.querySelector('#results');
const summary = document.querySelector('#summary');
const detail = document.querySelector('#detail');
const bookURL = import.meta.env.VITE_BOOK_URL || (import.meta.env.DEV ? 'http://localhost:5174/' : '../hole/');
let rows = [], selected, revision = 0;

function el(tag, text, classes) {
  const node = document.createElement(tag);
  if (classes) node.className = classes;
  node.textContent = text;
  return node;
}
function link(text, href, classes = 'pill') {
  const node = el('a', text, classes);
  node.href = href;
  return node;
}

function renderRows() {
  const matches = search(rows, query.value);
  summary.textContent = matches.length
    ? `${matches.length} ${matches.length === 1 ? 'Course' : 'Courses'}` : 'No Matching Courses';
  results.replaceChildren(...matches.map(([id, name, , book]) => {
    const item = el('li', '');
    const button = el('button', '');
    button.type = 'button';
    button.dataset.course = id;
    button.setAttribute('aria-pressed', id === selected);
    button.append(el('span', name), el('span', book ? 'Book ›' : '›'));
    button.addEventListener('click', () => select(id, true));
    item.append(button);
    return item;
  }));
}

async function select(id, reveal = false) {
  selected = id;
  const here = ++revision;
  for (const row of results.querySelectorAll('button')) row.setAttribute('aria-pressed', row.dataset.course === id);
  detail.replaceChildren(el('p', 'Loading Course'));
  try {
    const course = await catalogAsset(`courses/${id}.json`).catch(async error => {
      const saved = await storage('readonly', 'saved:' + id).catch(() => null);
      if (!saved) throw error;
      return saved;
    });
    if (here !== revision) return;
    const save = el('button', 'Save Details', 'pill');
    save.type = 'button';
    const status = el('p', '');
    status.setAttribute('role', 'status');
    save.onclick = async () => {
      try {
        await storage('readwrite', 'saved:' + id, course);
        status.textContent = 'Details Saved on This Device.';
      } catch {
        status.textContent = 'Could Not Save Details.';
      }
    };
    detail.replaceChildren(
      el('p', course.location.toLowerCase() === 'stanford' ? 'Stanford' : course.location, 'kicker'),
      el('h3', course.name),
      el('p', course.holes ? `${course.holes} Holes` : 'Hole Count Unavailable'),
      ...(course.book ? [link('Open Yardage Book', bookURL, 'pill primary')] : []),
      save,
      link('View OSM Record', course.source),
      status
    );
    if (reveal && matchMedia('(max-width:630px)').matches) detail.scrollIntoView({ block: 'nearest' });
  } catch {
    if (here === revision) detail.replaceChildren(el('p', 'Course Details Unavailable'));
  }
}

try {
  const manifest = await catalogAsset('manifest.json');
  rows = (await Promise.all(manifest.shards.map(shard => catalogAsset(shard + '.json')))).flat();
  renderRows();
  query.addEventListener('input', renderRows);
  const featured = rows.find(row => row[3]) || rows[0];
  if (featured) await select(featured[0]);
} catch {
  summary.textContent = 'Course Catalog Unavailable';
  detail.hidden = true;
}
