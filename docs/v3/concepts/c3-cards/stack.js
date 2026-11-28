const $ = (id) => document.getElementById(id);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const pars = [4, 4, 3, 5, 4, 4, 3, 5, 4, 4, 3, 5, 4, 4, 3, 4, 5, 4];
const yards = [392, 416, 167, 536, 384, 407, 186, 521, 378, 402, 156, 548, 399, 421, 178, 374, 512, 411];
const sampleDeltas = [-1, 0, 0, 1, 0, 1, 0, -1, 1, 0, 0, 0, -1, 1, 0, 1, -1, 1];
const samplePutts = [1, 2, 2, 2, 2, 3, 2, 1, 2, 2, 1, 2, 1, 3, 2, 2, 1, 2];
const sampleMisses = {1: 'Left', 5: 'Right', 8: 'Left', 13: 'Right', 15: 'Left'};
const sampleGreens = [0, 2, 4, 6, 7, 9, 11, 12, 14, 16];
const sample = pars.map((par, i) => ({
  strokes: par + sampleDeltas[i], putts: samplePutts[i],
  fairway: par === 3 ? null : sampleMisses[i] ?? 'Hit', green: sampleGreens.includes(i) ? 'Yes' : 'No',
}));
const empty = () => ({strokes: null, putts: null, fairway: null, green: null});
const fresh = () => ({index: 0, holes: [], draft: empty(), undo: [], pending: false});
const storageKey = 'pin-stack-concept-round-v1';
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const number = (n) => String(n).padStart(2, '0');
const announce = (text) => { $('announcement').textContent = text; };
const scoreName = (diff) => ({'-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double Bogey'})[diff]
  ?? (diff < 0 ? `−${Math.abs(diff)}` : `+${diff}`);
const tone = (diff) => diff < -1 ? 'eagle' : diff === -1 ? 'birdie' : diff === 1 ? 'bogey' : diff > 1 ? 'double' : 'even';
const signed = (diff) => diff < 0 ? `−${Math.abs(diff)}` : diff > 0 ? `+${diff}` : 'Even';
const screens = ['home', 'record', 'complete', 'summary'];
const running = new WeakMap();
const live = new URLSearchParams(location.search).get('sample') === '1';
let round = fresh();
let screen = 'home';
let reviewingSample = false;
let shown = [];
let cumulative = [];
let fanIndex = -1;
let fanCards = [];
let fanPosition = 0;
let fanTarget = 0;
let fanFrame;
let fanDrag;
let gesture;
let cardFrame;
let cardOffset = 0;
let sourceRect;
let lesson = [];
let taught = false;

try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved && Array.isArray(saved.holes) && Array.isArray(saved.undo) && saved.draft) round = saved;
  taught = localStorage.getItem('pin-stack-gesture-peek') === 'seen';
} catch {}

function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(round)); } catch {}
}

function animate(el, frames, options) {
  running.get(el)?.cancel();
  if (motion.matches) return;
  const a = el.animate(frames, {easing: 'cubic-bezier(.16, 1, .3, 1)', ...options});
  running.set(el, a);
  return a;
}

function started() {
  return !!(round.holes.length || round.undo.length || Object.values(round.draft).some(v => v !== null));
}

function stopLesson() {
  for (const animation of lesson) animation?.cancel();
  lesson = [];
}

function peekGestures() {
  if (taught || motion.matches) return;
  taught = true;
  try { localStorage.setItem('pin-stack-gesture-peek', 'seen'); } catch {}
  lesson = [
    animate($('score-number'), [
      {transform: 'none'},
      {transform: 'translateY(-34%)', offset: .43},
      {transform: 'translateY(5%)', offset: .77},
      {transform: 'none'},
    ], {duration: 510, delay: 330}),
    animate($('active-card'), [
      {transform: 'none'},
      {transform: 'translateY(-24px) rotateX(6deg)', offset: .42},
      {transform: 'translateY(2px)', offset: .76},
      {transform: 'none'},
    ], {duration: 540, delay: 670}),
  ];
}

function celebrate() {
  if (motion.matches) return;
  const shine = $('receipt-shine');
  animate(shine, [
    {transform: 'translateX(-68%)', opacity: 0},
    {transform: 'translateX(-15%)', opacity: .68, offset: .42},
    {transform: 'translateX(64%)', opacity: 0},
  ], {duration: 610, delay: 220});
  const sparks = $('sparks');
  for (let i = 0; i < 15; i++) {
    const spark = document.createElement('i');
    spark.className = 'spark';
    sparks.append(spark);
    const angle = (Math.PI * 2 * i) / 15;
    const x = Math.cos(angle) * (104 + (i % 4) * 16);
    const y = Math.sin(angle) * (94 + (i % 3) * 25);
    const s = i % 2 === 0 ? 1 : -1;
    animate(spark, [
      {transform: 'translate(0, 0) scale(.45)', opacity: 0},
      {transform: `translate(${x * .68}px, ${y * .68}px) rotate(${s * 28}deg)`, opacity: .88, offset: .32},
      {transform: `translate(${x}px, ${y + 32}px) rotate(${s * 120}deg)`, opacity: 0},
    ], {duration: 650 + (i % 4) * 26, delay: 190 + (i % 5) * 11}).finished.then(() => spark.remove(), () => spark.remove());
  }
}

function show(name, focusHeading = true) {
  stopLesson();
  screen = name;
  for (const section of screens) $(section).hidden = section !== name;
  $('round-link').hidden = name !== 'record' || !round.holes.length;
  const title = $('folio-title');
  const status = $('folio-status');
  if (name === 'home') {
    const done = round.holes.length === pars.length && !round.pending;
    $('start').textContent = done ? 'View Scorecard' : started() ? 'Resume Round' : 'Start Round';
    $('home-status').textContent = done ? 'Round Complete' : started() ? `Hole ${round.index + 1} of 18` : 'Round 01';
    title.innerHTML = 'Juniper<br>Ridge';
    status.textContent = 'Play';
  } else if (name === 'record') {
    paintHole();
    peekGestures();
    title.innerHTML = `Hole<br>${number(round.index + 1)}`;
    status.textContent = `Par ${pars[round.index]}`;
  } else if (name === 'complete') {
    paintReceipt();
    title.innerHTML = `Hole ${number(round.index + 1)}<br>Complete`;
    status.textContent = `${round.holes.length} Saved`;
  } else {
    title.textContent = 'Scorecard';
    status.textContent = `${shown.length} of 18 Holes`;
  }
  if (focusHeading) $(name).querySelector('h1').focus({preventScroll: true});
  if (name === 'complete' && sourceRect) {
    const to = $('saved-card').getBoundingClientRect();
    const dx = sourceRect.left + sourceRect.width / 2 - to.left - to.width / 2;
    const dy = sourceRect.top + sourceRect.height / 2 - to.top - to.height / 2;
    animate($('saved-card'), [
      {transform: `translate3d(${dx}px,${dy}px,0) scale(${sourceRect.width / to.width}, ${sourceRect.height / to.height}) rotateX(0deg)`, opacity: .97},
      {transform: 'translate3d(21px,-104px,54px) rotateX(42deg) rotateZ(23deg) scale(.86)', opacity: 1, offset: .34},
      {transform: 'translate3d(-11px,12px,0) rotateX(-6deg) rotateZ(-10deg) scale(1.035)', offset: .73},
      {transform: 'rotate(-7deg)'},
    ], {duration: 690, easing: 'cubic-bezier(.25,.72,.27,1)'});
    for (const leaf of document.querySelectorAll('.receipt-back')) animate(leaf, [
      {opacity: 0}, {opacity: 1},
    ], {duration: 270, delay: 135});
    if (round.draft.strokes < pars[round.index]) celebrate();
    sourceRect = null;
  } else {
    const lead = {home: '.cover-deck', record: '.ticket-deck', complete: '.receipt-deck', summary: '.summary-title'}[name];
    animate($(name).querySelector(lead), [
      {transform: 'translateY(14px) scale(.985)', opacity: .72}, {transform: 'none', opacity: 1},
    ], {duration: 265});
  }
}

function roll(id, value, direction, tracking) {
  const el = $(id);
  const text = value ?? '−';
  if (el.textContent === String(text)) return;
  const sign = direction < 0 ? -1 : 1;
  const duration = tracking ? 115 : 235;
  if (id === 'score-number') el.parentElement.toggleAttribute('data-wide', String(text).length > 1);
  if ((id === 'score-number' || id === 'running-total') && !motion.matches) {
    el.parentElement.querySelector('.outgoing')?.remove();
    const previous = document.createElement(el.localName);
    previous.className = 'outgoing';
    previous.textContent = el.textContent;
    previous.setAttribute('aria-hidden', 'true');
    el.before(previous);
    animate(previous, [
      {transform: 'none', opacity: .75},
      {transform: `translateY(${-sign * 94}%)`, opacity: 0},
    ], {duration}).finished.then(() => previous.remove(), () => previous.remove());
  }
  el.textContent = text;
  animate(el, [
    {transform: `translateY(${sign * 82}%)`},
    {transform: 'none'},
  ], {duration});
}

function paintHole(previous, tracking) {
  const {draft, index, undo} = round;
  const par = pars[index];
  $('hole-title').textContent = `Hole ${index + 1}`;
  $('hole-distance').textContent = `${yards[index]} Yards`;
  $('hole-par').textContent = `Par ${par}`;
  $('hole-progress').textContent = `${number(index + 1)} / 18`;
  roll('score-number', draft.strokes, (draft.strokes ?? 0) - (previous?.strokes ?? 0), tracking);
  roll('putt-number', draft.putts, (draft.putts ?? 0) - (previous?.putts ?? 0), tracking);
  const card = $('active-card');
  const nextTone = draft.strokes === null ? '' : tone(draft.strokes - par);
  if ((card.dataset.tone ?? '') !== nextTone && previous) {
    const film = $('tint-film');
    film.dataset.tone = card.dataset.tone ?? '';
    animate(film, [
      {opacity: .94, transform: 'scale(1)'},
      {opacity: 0, transform: 'scale(.97)'},
    ], {duration: tracking ? 170 : 260});
  }
  card.dataset.tone = nextTone;
  $('score-type').textContent = draft.strokes === null ? '' : scoreName(draft.strokes - par);
  $('stroke-less').disabled = draft.strokes === null || draft.strokes <= 1;
  $('stroke-more').disabled = draft.strokes === 20;
  $('putt-less').disabled = draft.putts === 0;
  $('putt-more').disabled = draft.putts !== null && draft.putts >= (draft.strokes ?? 20);
  $('stroke-more').parentElement.setAttribute('aria-label', `Strokes: ${draft.strokes ?? 'Not Entered'}`);
  $('putt-more').parentElement.setAttribute('aria-label', `Putts: ${draft.putts ?? 'Not Entered'}`);
  $('putt-more').parentElement.toggleAttribute('data-selected', draft.putts !== null);
  $('fairway').previousElementSibling.textContent = par === 3 ? 'Fairway N/A' : 'Fairway';
  $('fairway').hidden = par === 3;
  for (const field of ['fairway', 'green']) {
    const track = $(field);
    let selection = -1;
    for (const [i, button] of Array.from(track.querySelectorAll('button')).entries()) {
      const picked = button.dataset.value === draft[field];
      if (picked) selection = i;
      button.setAttribute('aria-pressed', String(picked));
    }
    track.toggleAttribute('data-selected', selection !== -1);
    if (selection !== -1) track.style.setProperty('--segment', selection);
  }
  $('undo').disabled = !undo.length;
  $('finish').disabled = draft.strokes === null;
}

function commit(next, label) {
  const previous = round.draft;
  if (Object.keys(previous).every(k => next[k] === previous[k])) return;
  round.undo.push(previous);
  round.draft = next;
  persist();
  paintHole(previous);
  if (label) announce(label);
}

function withStrokes(value, draft = round.draft) {
  return {...draft, strokes: value, putts: value !== null && draft.putts !== null ? Math.min(draft.putts, value) : draft.putts};
}

function setStrokes(delta) {
  const value = clamp((round.draft.strokes ?? 0) + delta, 1, 20);
  commit(withStrokes(value), `${value} ${value === 1 ? 'Stroke' : 'Strokes'}`);
}

function setPutts(delta) {
  const value = clamp((round.draft.putts ?? 0) + delta, 0, round.draft.strokes ?? 20);
  commit({...round.draft, putts: value}, `${value} ${value === 1 ? 'Putt' : 'Putts'}`);
}

function undoDraft() {
  if (!round.undo.length) return;
  const previous = round.draft;
  round.draft = round.undo.pop();
  persist();
  paintHole(previous);
  announce('Last Change Undone');
}

function paintReceipt() {
  const {index, holes} = round;
  const {strokes, putts} = holes[index];
  const par = pars[index];
  $('complete-title').textContent = `Hole ${index + 1} Complete`;
  $('complete-progress').textContent = `${number(index + 1)} / 18`;
  $('receipt-hole').textContent = `Hole ${number(index + 1)}`;
  $('receipt-score').textContent = strokes;
  $('receipt-type').textContent = scoreName(strokes - par);
  $('receipt-par').textContent = `Par ${par}`;
  $('receipt-putts').textContent = putts === null ? 'Putts –' : `${putts} ${putts === 1 ? 'Putt' : 'Putts'}`;
  $('saved-card').dataset.tone = tone(strokes - par);
  $('sparks').replaceChildren();
  const leaves = holes.slice(Math.max(0, index - 4), index).map((hole, i, visible) => {
    const leaf = document.createElement('div');
    const depth = visible.length - i;
    const sign = depth % 2 ? 1 : -1;
    leaf.className = 'receipt-leaf';
    leaf.dataset.tone = tone(hole.strokes - pars[index - depth]);
    leaf.style.transform = `translate(${sign * depth * 4}px, ${depth * 3}px) rotate(${sign * (4 + depth * 2)}deg)`;
    return leaf;
  });
  $('receipt-leaves').replaceChildren(...leaves);
  $('saved-count').textContent = `${holes.length} of 18 Saved`;
  $('next').textContent = holes.length === pars.length ? 'View Scorecard' : 'Next Hole';
}

function finishHole() {
  if (round.draft.strokes === null || round.pending) return;
  sourceRect = $('active-card').getBoundingClientRect();
  round.holes.push({...round.draft});
  round.pending = true;
  persist();
  resetCard();
  show('complete');
  announce('Hole Saved');
}

function plantCard(offset) {
  cardOffset = offset;
  $('active-card').style.transform = offset && !motion.matches
    ? `translateY(${offset}px) rotateX(${offset * -.115}deg) scale(${1 - Math.abs(offset) / 1800})`
    : '';
}

function resetCard() {
  cancelAnimationFrame(cardFrame);
  plantCard(0);
}

function spring(position, velocity, target, draw, next, stiffness = 420) {
  if (motion.matches) {
    draw(target);
    return;
  }
  let then = performance.now();
  function step(now) {
    const dt = Math.min(.025, (now - then) / 1000);
    then = now;
    velocity += ((target - position) * stiffness - velocity * 32) * dt;
    position += velocity * dt;
    if (motion.matches || (Math.abs(target - position) < .004 && Math.abs(velocity) < .02)) {
      draw(target);
      return;
    }
    draw(position);
    next(requestAnimationFrame(step));
  }
  next(requestAnimationFrame(step));
}

$('active-card').addEventListener('pointerdown', (event) => {
  if (event.target.closest('button') || event.button !== 0 || !event.isPrimary) return;
  cancelAnimationFrame(cardFrame);
  const handle = !!event.target.closest('#throw-zone');
  gesture = {id: event.pointerId, y: event.clientY, last: event.clientY,
    time: performance.now(), velocity: 0, mode: handle ? 'throw' : 'scrub', offset: cardOffset, before: round.draft};
  event.currentTarget.setPointerCapture(event.pointerId);
});
$('record').addEventListener('pointerdown', stopLesson, {capture: true});
$('record').addEventListener('keydown', stopLesson, {capture: true});
$('active-card').addEventListener('pointermove', (event) => {
  if (event.pointerId !== gesture?.id) return;
  const g = gesture;
  const y = event.clientY - g.y;
  const time = performance.now();
  g.velocity = (event.clientY - g.last) / Math.max(1, time - g.time);
  g.last = event.clientY;
  g.time = time;
  if (g.mode === 'throw') {
    const lift = Math.min(y, 0);
    plantCard(g.offset + Math.max(-145, lift) + Math.min(0, lift + 145) * .21 + Math.max(0, y) * .14);
    return;
  }
  if (Math.abs(y) < 12 && !g.moved) return;
  g.moved = true;
  const steps = Math.sign(-y) * Math.floor((Math.abs(y) + 10) / 22);
  const base = g.before.strokes ?? (steps < 0 ? pars[round.index] : 0);
  const value = steps === 0 ? g.before.strokes : clamp(base + steps, 1, 20);
  if (value === round.draft.strokes) return;
  const previous = round.draft;
  round.draft = withStrokes(value, g.before);
  paintHole(previous, true);
});

function releaseCard(event) {
  if (event.pointerId !== gesture?.id) return;
  const g = gesture;
  gesture = null;
  const cancelled = event.type === 'pointercancel' || event.type === 'lostpointercapture';
  if (g.mode === 'throw') {
    const y = event.clientY - g.y;
    const velocity = performance.now() - g.time < 85 ? g.velocity : 0;
    if (!cancelled && round.draft.strokes !== null && (y < -90 || (y < -23 && velocity < -.5))) {
      finishHole();
      return;
    }
    spring(cardOffset, Math.max(-900, Math.min(900, velocity * 1000)), 0, plantCard, id => { cardFrame = id; }, 580);
  } else if (cancelled) {
    const previous = round.draft;
    round.draft = g.before;
    paintHole(previous);
  } else if (round.draft.strokes !== g.before.strokes) {
    round.undo.push(g.before);
    persist();
    paintHole();
    announce(`${round.draft.strokes} ${round.draft.strokes === 1 ? 'Stroke' : 'Strokes'}`);
  }
}

for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) $('active-card').addEventListener(event, releaseCard);

function cardMarkup(hole, index) {
  const diff = hole.strokes - pars[index];
  return `<div class="fan-card" data-tone="${tone(diff)}">
    <div class="receipt-top"><span>Hole ${number(index + 1)}</span><span>Par ${pars[index]}</span></div>
    <strong>${hole.strokes}</strong><span class="receipt-type">${scoreName(diff)}</span>
    <svg class="receipt-art" viewBox="0 0 550 390" aria-hidden="true"><use href="#land"/></svg>
    <div class="receipt-foot"><span>${hole.putts === null ? 'Putts –' : `${hole.putts} ${hole.putts === 1 ? 'Putt' : 'Putts'}`}</span></div>
  </div>`;
}

function drawFan(position) {
  fanPosition = position;
  const last = fanCards.length - 1;
  const nearest = clamp(Math.round(position), 0, last);
  for (let i = 0; i <= last; i++) {
    const card = fanCards[i];
    const delta = i - position;
    const d = Math.abs(delta);
    card.style.opacity = d > 4.5 ? '0' : String(clamp((4.5 - d) * 2, 0, 1));
    if (d > 4.5) continue;
    const offset = Math.sign(delta) * (Math.min(d, 1) * 41 + Math.max(d - 1, 0) * 19);
    const height = d * 15;
    card.style.transform = `translate(-50%, -50%) translate3d(${offset}%, ${height}px, ${34 - d * 60}px) rotateY(${clamp(delta, -3, 3) * -16}deg) rotateX(${d * 2.5}deg) rotateZ(${delta * 11}deg)`;
    card.style.setProperty('--dim', String(Math.min(.36, d * .11)));
    card.style.zIndex = 100 - Math.round(d * 14);
  }
  if (nearest === fanIndex) return;
  const direction = nearest - fanIndex;
  if (fanIndex === -1) $('running-total').textContent = cumulative[nearest];
  else roll('running-total', cumulative[nearest], direction, true);
  fanIndex = nearest;
  $('running-label').textContent = `Through ${number(nearest + 1)}`;
  $('fan-label').textContent = `Hole ${number(nearest + 1)} / ${number(fanCards.length)}`;
  $('scrubber').value = nearest + 1;
  $('scrubber').setAttribute('aria-valuetext', `Hole ${nearest + 1}, ${shown[nearest].strokes} Strokes, ${scoreName(shown[nearest].strokes - pars[nearest])}`);
  $('prev-card').disabled = nearest === 0;
  $('next-card').disabled = nearest === last;
}

function selectCard(index, velocity = 0) {
  fanTarget = clamp(index, 0, fanCards.length - 1);
  cancelAnimationFrame(fanFrame);
  spring(fanPosition, velocity, fanTarget, drawFan, id => { fanFrame = id; });
  const hole = shown[fanTarget];
  announce(`Hole ${fanTarget + 1}, ${hole.strokes} ${hole.strokes === 1 ? 'Stroke' : 'Strokes'}`);
}

function summary(useSample, focusHeading = true) {
  reviewingSample = useSample;
  shown = useSample ? sample : round.holes;
  if (!shown.length) return;
  $('summary-mode').textContent = useSample ? 'Sample Round' : `${shown.length} of 18 Holes`;
  let strokes = 0;
  cumulative = shown.map(hole => (strokes += hole.strokes));
  const toPar = strokes - pars.slice(0, shown.length).reduce((sum, par) => sum + par, 0);
  $('round-total').textContent = strokes;
  $('round-result').textContent = signed(toPar);
  $('round-result').dataset.result = toPar < 0 ? 'under' : toPar > 0 ? 'over' : 'even';
  const rate = (field, hit) => {
    const recorded = shown.filter(hole => hole[field] !== null);
    return recorded.length ? `${recorded.filter(hole => hole[field] === hit).length} / ${recorded.length}` : '–';
  };
  $('total-putts').textContent = shown.some(h => h.putts !== null) ? shown.reduce((sum, h) => sum + (h.putts ?? 0), 0) : '–';
  $('total-fairways').textContent = rate('fairway', 'Hit');
  $('total-green').textContent = rate('green', 'Yes');
  cancelAnimationFrame(fanFrame);
  $('fan').innerHTML = shown.map(cardMarkup).join('');
  fanCards = [...$('fan').children];
  $('scrubber').max = shown.length;
  $('scrubber').disabled = shown.length < 2;
  fanIndex = -1;
  fanTarget = useSample ? 4 : shown.length - 1;
  drawFan(fanTarget);
  $('back').textContent = useSample || (!round.pending && round.holes.length === pars.length) ? 'Back to Play' : 'Resume Round';
  show('summary', focusHeading);
}

$('fan-space').addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !event.isPrimary) return;
  cancelAnimationFrame(fanFrame);
  fanDrag = {id: event.pointerId, x: event.clientX, start: fanPosition, last: event.clientX, time: performance.now(), velocity: 0};
  event.currentTarget.setPointerCapture(event.pointerId);
});
$('fan-space').addEventListener('pointermove', (event) => {
  if (event.pointerId !== fanDrag?.id) return;
  const time = performance.now();
  fanDrag.velocity = (fanDrag.last - event.clientX) / Math.max(1, time - fanDrag.time);
  fanDrag.last = event.clientX;
  fanDrag.time = time;
  const position = fanDrag.start + (fanDrag.x - event.clientX) / 68;
  const bounded = clamp(position, 0, fanCards.length - 1);
  drawFan(motion.matches ? Math.round(bounded) : bounded + (position - bounded) * .2);
});

function releaseFan(event) {
  if (event.pointerId !== fanDrag?.id) return;
  const velocity = event.type === 'pointerup' && performance.now() - fanDrag.time < 90
    ? clamp(fanDrag.velocity * 1000 / 68, -13, 13) : 0;
  fanDrag = null;
  selectCard(Math.round(fanPosition + velocity * .09), velocity);
}

for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) $('fan-space').addEventListener(event, releaseFan);
$('prev-card').addEventListener('click', () => selectCard(fanTarget - 1));
$('next-card').addEventListener('click', () => selectCard(fanTarget + 1));
$('scrubber').addEventListener('input', e => {
  cancelAnimationFrame(fanFrame);
  fanTarget = Number(e.target.value) - 1;
  drawFan(fanTarget);
});

$('start').addEventListener('click', () => {
  if (round.pending) show('complete');
  else if (round.holes.length === pars.length) summary(false);
  else show('record');
});
$('sample').addEventListener('click', () => summary(!round.holes.length));
for (const button of document.querySelectorAll('[data-home]')) button.addEventListener('click', () => show('home'));
$('round-link').addEventListener('click', () => summary(false));
$('back').addEventListener('click', () => show(reviewingSample || (!round.pending && round.holes.length === pars.length) ? 'home' : round.pending ? 'complete' : 'record'));
$('stroke-less').addEventListener('click', () => setStrokes(-1));
$('stroke-more').addEventListener('click', () => setStrokes(1));
$('putt-less').addEventListener('click', () => setPutts(-1));
$('putt-more').addEventListener('click', () => setPutts(1));
for (const field of ['fairway', 'green']) {
  $(field).addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const next = round.draft[field] === button.dataset.value ? null : button.dataset.value;
    commit({...round.draft, [field]: next}, next ?? 'Selection Cleared');
  });
}
$('undo').addEventListener('click', undoDraft);
$('finish').addEventListener('click', finishHole);
$('unfinish').addEventListener('click', () => {
  round.draft = round.holes.pop();
  round.pending = false;
  persist();
  show('record');
  announce('Hole Restored');
});
$('next').addEventListener('click', () => {
  round.pending = false;
  if (round.holes.length === pars.length) {
    persist();
    summary(false);
    return;
  }
  round.index += 1;
  round.draft = empty();
  round.undo = [];
  persist();
  show('record');
});

if (live) summary(true, false);
else if (started()) show('home');
