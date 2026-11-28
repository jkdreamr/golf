// Run from the detached worktree: node /absolute/path/pin-v2-webkit.mjs
// Requires npm i there and npm run dev -- --host 127.0.0.1 --port 4178 --strictPort.
import { createRequire } from 'node:module';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
const require = createRequire(resolve(process.cwd(), 'package.json'));
const { webkit, devices } = require('playwright');
const { expect } = require('@playwright/test');
const out = process.env.PIN_OUT ?? dirname(fileURLToPath(import.meta.url));
const url = process.env.PIN_URL ?? 'http://127.0.0.1:4178/';
const widths = (process.env.PIN_WIDTHS ?? '390,1440').split(',').map(Number);
const replay = process.env.PIN_REPLAY ? createInterface({input: process.stdin}) : null;
const lines = replay?.[Symbol.asyncIterator]();
async function screenGate(label) {
  if (!lines) return;
  console.log('REPLAY GATE — press Enter:', label);
  await lines.next();
}
const course = 'Maple Brook Golf Club';
const archived = 'Cedar Hollow Links';
await mkdir(out, {recursive: true});
const browser = await webkit.launch({headless: !process.env.PIN_HEADED});
const results = [];
for (const width of widths) {
  const mobile = width === 390;
  const context = await browser.newContext({
    ...devices[mobile ? 'iPhone 13' : 'Desktop Safari'],
    viewport: {width, height: mobile ? 844 : 900}, deviceScaleFactor: 1,
    locale: 'en-US', timezoneId: 'UTC', colorScheme: 'light',
  });
  // Capture trusted top-level physical interaction events. Compatibility mouse
  // events are not counted. click is separately recorded for auditing activation.
  await context.addInitScript(() => {
    window.pinClock = null;
    for (const type of ['pointerdown','pointerup','click','keydown','keyup','input']) {
      window.addEventListener(type, event => {
        if (!window.pinClock || !event.isTrusted) return;
        const target = event.target.closest?.('button,a,input,select,textarea,label,[role="button"]');
        window.pinClock.events.push({
          type, atMs: +(performance.now() - window.pinClock.start).toFixed(3),
          pointerType: event.pointerType || undefined, key: event.key,
          target: target?.getAttribute('aria-label') || target?.textContent.trim().replace(/\s+/g,' ').slice(0,90) || target?.name || target?.tagName,
        });
      }, true);
    }
  });
  const p = await context.newPage();
  p.setDefaultTimeout(5500);
  const telemetry = {width, webkit: browser.version(), tasks: {}, exploration: [], pageErrors: []};
  results.push(telemetry);
  p.on('pageerror', e => telemetry.pageErrors.push(e.message));
  const b = (name, root = p) => root.getByRole('button', {name, exact: typeof name === 'string'});
  const h = (name, root = p) => root.getByRole('heading', {name, exact: true});
  const d = name => p.getByRole('dialog', {name, exact:true});
  const l = (name, root = p) => root.getByRole('link', {name, exact: typeof name === 'string'});
  const interact = x => mobile ? x.tap() : x.click();
  const press = (name, root) => interact(b(name, root));
  const nav = name => interact(l(name, ['Home','Game','Practice','Journal'].includes(name) ? p.getByRole('navigation',{name:'Main navigation'}) : p));
  const close = (root) => press('Close dialog', root);
  const shot = (name, side) => p.screenshot({path: `${out}/${width}-${name}-${side}.png`, scale:'css', animations:'disabled'});
  const full = d('Record round');
  const completed = d('Round complete');
  const drill = d('Putting ladder');
  const setup = d('Start a round');
  const waitSaved = async () => expect(full.getByRole('status').filter({hasText:'Saved on this Device'})).toBeAttached();
  const showRoundSetup = async () => {
    await press('Record');
    await press('Record a Round',d('What are you recording?'));
  };
  const score = (i, n) => p.getByRole('spinbutton',{name:`Hole ${i} ${n}`,exact:true});
  const scores = [5,4,3,5,4,4,4,4,5];
  const pars = [4,4,3,5,4,4,3,4,5];
  async function seedPast(name, date, withCard) {
    await showRoundSetup();
    await setup.getByRole('textbox',{name:'Course Name'}).fill(name);
    await press('9',setup);
    await setup.getByRole('combobox',{name:'Entry method'}).selectOption('table');
    await setup.getByLabel('Date played').fill(date);
    await setup.getByRole('textbox',{name:/Tees/}).fill('White');
    if (withCard) for (let n=1; n<=9; n++) {
      await score(n,'par').fill(String(pars[n-1]));
      await score(n,'yardage').fill(String([365,380,148,501,343,391,162,405,495][n-1]));
    }
    await press('Start Round',setup);
    const table = d('Spreadsheet');
    await expect(table).toBeVisible();
    for (let n=1; n<=9; n++) {
      await score(n,'score').fill(String(scores[n-1]));
      await score(n,'putts').fill(String(n === 2 ? 1 : 2));
    }
    await press('Finish round',table);
    await expect(h('Round complete',completed)).toBeVisible();
    await press('Done',completed);
    await expect(h('Game')).toBeVisible();
  }
  // Ready assertions and screenshot are outside timing. The ready marker is
  // recorded after two rAFs; end is sampled after the specified Playwright
  // postconditions + two rAFs. Same document (hash routes) for every sample.
  // Report both ready-to-verified and first physical input-to-verified.
  async function measure(name, start, end, steps, verify) {
    await shot(name,'before');
    await p.evaluate(() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => {
      window.pinClock = {start: performance.now(), events: []}; res();
    }))));
    const trace = [];
    for (const [label, action] of steps) {
      const from = await p.evaluate(() => window.pinClock.events.length);
      await action();
      const events = await p.evaluate(from => window.pinClock.events.slice(from), from);
      trace.push({action:label, events});
    }
    await verify();
    const sample = await p.evaluate(() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => {
      const {start,events} = window.pinClock;
      window.pinClock = null;
      const elapsedMs = +(performance.now() - start).toFixed(3);
      const first = events.find(x => x.type === 'pointerdown' || x.type === 'keydown');
      res({elapsedMs, fromFirstInputMs: +(elapsedMs - first.atMs).toFixed(3),
        pointerActions: events.filter(x => x.type === 'pointerdown').length,
        pointerTypes: [...new Set(events.filter(x => x.type === 'pointerdown').map(x=>x.pointerType))],
        clickEvents: events.filter(x => x.type === 'click').length,
        keys: events.filter(x => x.type === 'keydown').map(x=>x.key), events});
    }))));
    telemetry.tasks[name] = {start,end,...sample,trace};
    await shot(name,'after');
    console.log(width,name,sample.elapsedMs,sample.fromFirstInputMs,sample.pointerActions,sample.pointerTypes,sample.keys);
  }
  function check(name, fn) {
    return (async () => {
      try { await fn(); telemetry.exploration.push({name,result:'passed'}); console.log(width,'PASS',name); }
      catch (e) { telemetry.exploration.push({name,result:'failed',error:String(e)}); console.error(width,'FAILED',name,String(e)); await shot(`extra-${telemetry.exploration.length}`,'failure'); }
    })();
  }
  try {
    await p.goto(url);
    if (await p.evaluate(() => innerWidth) !== width) throw Error('Unexpected CSS viewport width');
    await interact(l('Open app').first());
    const welcome = b('Get started');
    await expect(welcome.or(h('Home')).first()).toBeVisible();
    if (await welcome.isVisible()) await interact(welcome);
    await seedPast(archived,'2025-04-12',false);
    await seedPast(course,'2025-05-03',true);
    await nav('Home');
    await expect(h('Home')).toBeVisible();
    await expect(h(course)).toBeVisible();
    await nav('Settings');
    await nav('Courses');
    await expect(p.getByText(course,{exact:true})).toBeVisible();
    await expect(p.getByText(archived,{exact:true})).toBeVisible();
    await shot('courses','saved');
    await nav('Home');
    await expect(h(course)).toBeVisible();
    await expect(b('Record a round')).toBeVisible();
    await press('Record a round');
    await expect(b(`Quick start ${course}`,setup)).toBeVisible();
    await shot('01-start-round','setup');
    await setup.getByRole('combobox',{name:'Stat Sheet'}).scrollIntoViewIfNeeded();
    await shot('01-start-round','setup-options');
    await close(setup);
    await screenGate('Home course populated; start round');
    await measure('01-start-round','Home with saved course and recorded history', 'Maple Brook live recorder, untouched hole 1, White tee, par 4 / 365 yd',[
      ['Home → Record a round',()=>press('Record a round')],
      ['Quick start Maple Brook Golf Club',()=>press(`Quick start ${course}`,setup)],
    ],async()=>{
      await expect(h(course,full)).toBeVisible();
      await expect(h('Hole 1',full)).toBeVisible();
      await expect(full.getByText('Par 4 · 365 yd')).toBeVisible();
      await expect(full.getByText('White',{exact:true})).toBeVisible();
      await expect(full.getByRole('spinbutton',{name:'Strokes on this Hole'})).toBeEmpty();
      await expect(b('Go to hole 1, not entered',full)).toBeAttached();
    });
    await screenGate('Untouched Essential hole; record core values');
    await measure('02-essential-hole','Untouched par-4 Hole 1, Essential template','Hole 2 displayed, Hole 1 score and putts recorded and save queue drained',[
      ['Set 5 strokes',()=>press('Set 5 strokes',full)],
      ['Set 2 putts',()=>press('Set 2 putts',full)],
      ['Next hole',()=>press('Next hole',full)],
    ],async()=>{
      await expect(h('Hole 2',full)).toBeVisible();
      await expect(b('Go to hole 1, recorded',full)).toBeAttached();
      await waitSaved();
    });
    if (replay) {
      await screenGate('Hole 2 shown with Hole 1 saved; stop recording');
      break;
    }
    await expect(full.getByRole('spinbutton',{name:'Strokes on this Hole'})).toBeEmpty();
    await expect(b('Go to hole 2, not entered',full)).toBeAttached();
    await measure('02b-essential-plus-extras','Untouched par-4 Hole 2, Essential template','Hole 3 displayed; Hole 2 with score, putts, FIR and GIR; save queue drained',[
      ['Set 4 strokes',()=>press('Set 4 strokes',full)],
      ['Set 2 putts',()=>press('Set 2 putts',full)],
      ['Fairway Hit',()=>press('Hit',full.getByRole('group',{name:'Fairway result'}))],
      ['GIR Yes',()=>press('Yes',full.getByRole('group',{name:'Green in Regulation'}))],
      ['Next hole',()=>press('Next hole',full)],
    ],async()=>{
      await expect(h('Hole 3',full)).toBeVisible();
      await expect(b('Go to hole 2, recorded',full)).toBeAttached();
      await waitSaved();
    });
    await p.reload();
    await expect(h('Hole 3',full)).toBeVisible();
    await press('Previous hole',full);
    for (const [label,root] of [['Set 4 strokes',full],['Set 2 putts',full],['Hit',full.getByRole('group',{name:'Fairway result'})],['Yes',full.getByRole('group',{name:'Green in Regulation'})]]) {
      await expect(b(label,root)).toHaveAttribute('aria-pressed','true');
    }
    await shot('02b-essential-plus-extras','persisted');
    await press('Previous hole',full);
    await expect(b('Set 5 strokes',full)).toHaveAttribute('aria-pressed','true');
    await expect(b('Set 2 putts',full)).toHaveAttribute('aria-pressed','true');
    await expect(full.getByRole('group',{name:'Fairway result'}).locator('[aria-pressed="true"]')).toHaveCount(0);
    await expect(full.getByRole('group',{name:'Green in Regulation'}).locator('[aria-pressed="true"]')).toHaveCount(0);
    await shot('02-essential-hole','persisted');
    await press('Next hole',full);
    await press('Next hole',full);
    for(let n=3;n<=9;n++){
      await expect(h(`Hole ${n}`,full)).toBeVisible();
      await press(`Set ${scores[n-1]} strokes`,full);
      await press('Set 2 putts',full);
      if(n<9) await press('Next hole',full);
    }
    await waitSaved();
    await expect(b('Go to hole 9, recorded',full)).toBeAttached();
    await expect(b('Finish round',full)).toBeEnabled();
    await measure('03-finish-round','Hole 9 recorded; all nine holes recorded; Finish round enabled','Round complete with the intended course, nine holes and 38 strokes',[
      ['Finish round',()=>press('Finish round',full)]
    ],async()=>{
      await expect(h('Round complete',completed)).toBeVisible();
      await expect(completed.getByText(course,{exact:true})).toBeVisible();
      await expect(completed.getByRole('region',{name:'Round summary'})).toContainText('9 holes played');
      await expect(completed.getByRole('region',{name:'Round summary'})).toContainText('38');
    });
    await press('Done',completed);
    await nav('Practice');
    const routine = b(/^Putting ladder/,p.getByRole('region',{name:'Routines'}));
    await expect(h('Practice')).toBeVisible();
    await expect(routine).toBeVisible();
    await measure('04-start-practice','Practice routine library (Putting ladder ready)','Putting ladder runner with Made/Missed actions, attempt zero',[
      ['Putting ladder routine',()=>interact(routine)],
      ['Start',()=>press('Start')],
    ],async()=>{
      await expect(drill).toBeVisible();
      await expect(b('Made',drill)).toBeEnabled();
      await expect(b('Missed',drill)).toBeEnabled();
      await expect(drill.getByRole('list',{name:'3 ft: 0 of 5 recorded'})).toBeVisible();
    });
    await press('Pause practice',drill);
    await nav('Journal');
    const journalList=p.locator('.journal-list');
    const past=b(/Cedar Hollow Links/,journalList);
    const other=b(/Maple Brook Golf Club/,journalList);
    const search=p.getByRole('searchbox',{name:'Search History'});
    await expect(past).toBeVisible();
    await expect(other).toHaveCount(2);
    await expect(search).toBeEmpty();
    await measure('05-find-past-round','Journal with three rounds, empty query','Cedar Hollow Links April 12, 2025 scorecard, nine holes',[
      ['Activate Search History',()=>interact(search)],
      ['Type Cedar (five keydowns)',async()=>{await p.keyboard.type('Cedar'); await expect(past).toBeVisible(); await expect(other).toHaveCount(0);}],
      ['Open Cedar Hollow Links result',()=>interact(past)],
    ],async()=>{
      await expect(h(archived)).toBeVisible();
      await expect(p.getByRole('region',{name:'Round summary'})).toContainText('9 holes played');
    });
    await press('Back',p.locator('.play-review'));
    await nav('Settings');
    await expect(h('Settings')).toBeVisible();
    await expect(b(/^Appearance System/)).toBeVisible();
    await measure('06-change-setting','Settings with Appearance System (light system preference)','Appearance Dark, DOM theme and local persisted preference match',[
      ['Appearance System',()=>press(/^Appearance System/)],
      ['Dark',()=>press('Dark',d('Appearance'))],
    ],async()=>{
      await expect(b('Dark',d('Appearance'))).toHaveAttribute('aria-pressed','true');
      await expect(p.locator('html')).toHaveAttribute('data-theme','dark');
      expect(await p.evaluate(()=>localStorage.getItem('pin-theme'))).toBe('dark');
    });
    await p.reload();
    await expect(b(/^Appearance Dark/)).toBeVisible();
    await expect(p.locator('html')).toHaveAttribute('data-theme','dark');
    await shot('06-change-setting','after-reload');
    await press(/^Appearance Dark/);
    await press('System',d('Appearance'));
    await close(d('Appearance'));
    await explore();
  } catch (e) {
    telemetry.blocker = String(e);
    console.error(width,e);
    console.error((await p.locator('body').innerText().catch(()=>'' )).slice(0,6500));
    await shot('blocked','state');
  } finally {
    await writeFile(`${out}/pin-v2-traces.json`,JSON.stringify(results,null,2)+'\n');
    await context.close();
  }
  async function explore() {
    // Additional flows are independently reported and not included in timings.
    async function recover(name) {
      // Escape dismisses only currently open dialogs; never force navigation
      // by editing browser routes or writing app state.
      if ((await p.getByRole('dialog').count()) > 0) {
        await p.keyboard.press('Escape');
        if ((await p.getByRole('dialog').count()) > 0) await p.keyboard.press('Escape');
      }
      if (!(await h(name).isVisible())) await nav(name);
    }
    async function download(name, root, slug) {
      const [file] = await Promise.all([p.waitForEvent('download',{timeout:8000}),press(name,root)]);
      await file.saveAs(`${out}/${width}-${slug}`);
      return readFile(`${out}/${width}-${slug}`);
    }
    await check('Record menu → Practice; resume; batch entry; edit/delete attempt; finish; History',async()=>{
      await press('Record');
      await interact(l('Practice Session',d('What are you recording?')));
      const active = p.getByRole('region',{name:'In progress'});
      await press(/^Putting ladder/,active);
      await press('Enter set',drill);
      await press('4',d('Enter 3 ft as a set'));
      await press('Save 5 attempts');
      await press('Log',drill);
      const log=d('Attempts');
      await expect(log.getByRole('button',{name:/^Edit attempt/})).toHaveCount(5);
      await press(/^Edit attempt 1\b/,log);
      await press('Missed',log);
      await press('Save',log);
      await expect(b(/^Edit attempt 1\b.*3 ft · missed/,log)).toBeVisible();
      await press(/^Edit attempt 5\b/,log);
      await press('Delete',log);
      await press('Confirm delete',log);
      await expect(log.getByRole('button',{name:/^Edit attempt/})).toHaveCount(4);
      await close(log);
      await press('Finish',drill);
      const complete=d('Practice complete');
      await expect(complete.getByRole('region',{name:'Putting ladder'})).toContainText('3 of 4');
      await shot('extra-practice','saved-summary');
      await press('Done',complete);
      await nav('Journal');
      await expect(b(/Putting ladder/,p.locator('.journal-list'))).toBeVisible();
    });
    await check('Journal record picker → compose, filter and open note',async()=>{
      await recover('Journal');
      await press('Record');
      await interact(l('Journal entry',d('What are you recording?')));
      const note=d('New journal entry');
      await note.getByLabel('Title',{exact:true}).fill('Range reflection');
      await note.getByLabel('Note',{exact:true}).fill('Test data: smoother tempo on short irons.');
      await press('Save entry',note);
      await press('Entry type: All entries');
      const filter=d('Entry type');
      await press('Notes',filter);
      await expect(b(/Cedar Hollow Links/,p.locator('.journal-list'))).toHaveCount(0);
      await press(/Range reflection/,p.locator('.journal-list'));
      await expect(d('Range reflection').getByText(/smoother tempo/)).toBeVisible();
      await close(d('Range reflection'));
    });
    await check('Record review: metric, signature download, classification, round notes, More and spreadsheet paste/undo',async()=>{
      await recover('Home');
      await press('View scorecard');
      await expect(h(course)).toBeVisible();
      const review=p.locator('.play-review');
      await review.getByRole('combobox',{name:'Scorecard metric'}).selectOption({label:'Putts'});
      await expect(review.getByRole('heading',{name:'Scorecard'})).toBeVisible();
      const png=await download('Save PNG',review,'round-signature.png');
      expect(png.subarray(1,4).toString()).toBe('PNG');
      await press('Casual',review);
      await press('Competitive',d('Classification'));
      await expect(b('Competitive',review)).toBeVisible();
      await press('Round notes',review);
      await d('Round notes').getByRole('textbox').fill('Synthetic round: steady pace on the back stretch.');
      await close(d('Round notes'));
      await press('Edit holes',review);
      await press('Hole by hole',d('Edit holes'));
      await press('Go to hole 1, recorded',full);
      await press('No',full.getByRole('group',{name:'Green in Regulation'}));
      await press('More',full);
      const more=d('More');
      await more.getByRole('spinbutton',{name:'Penalties',exact:true}).fill('1');
      await more.getByLabel('Approach miss direction').selectOption('short');
      await more.getByLabel('Hole note').fill('Synthetic: short approach into wind.');
      await press('Spreadsheet',more);
      const table=d('Spreadsheet');
      await interact(score(1,'score'));
      await press('Paste cells',table);
      await table.getByRole('textbox',{name:/Paste from hole 1, strokes/i}).fill('6\n5');
      await press('Preview paste',table);
      await expect(table.getByRole('table',{name:'Pasted cells'})).toBeVisible();
      await press('Apply paste',table);
      await expect(score(1,'score')).toHaveValue('6');
      await expect(score(2,'score')).toHaveValue('5');
      await shot('extra-round','spreadsheet-applied');
      await press('Undo last change',table);
      await expect(score(1,'score')).toHaveValue('5');
      await expect(score(2,'score')).toHaveValue('4');
      await close(table);
      await press('Back',review);
    });
    await check('Game filters, metric target and source scorecard',async()=>{
      await recover('Game');
      await press('Filters');
      await p.getByRole('combobox',{name:'Course',exact:true}).selectOption({label:course});
      await expect(b('Filters · 1')).toHaveAttribute('aria-expanded','true');
      await press(/^GIR /);
      await press('More metrics');
      await press(/^Target/,d('More metrics'));
      await d('Target').getByRole('spinbutton').fill('55');
      await press('Save Target',d('Target'));
      await expect(p.getByText('Target · 55%',{exact:true})).toBeVisible();
      await shot('extra-game','filter-target');
      await press('Scoring');
      await interact(l('Open latest chart round'));
      await expect(h(course)).toBeVisible();
      await press('Back',p.locator('.play-review'));
      await expect(b('Filters · 1')).toBeVisible();
    });
    await check('Home Focus discovery, goal, rationale, recap and local Quick note draft',async()=>{
      await recover('Home');
      await interact(l(/Choose a focus|Open Focus/));
      await press(/Fewer three-putts/,p.getByRole('list',{name:'Choose a goal'}));
      await press('Start focus',d('Fewer three-putts'));
      await expect(p.getByRole('region',{name:'Focus readings'})).toBeVisible();
      await press('Ask ChatGPT');
      const ask=d('Ask ChatGPT');
      await press('Which statistics should I start tracking?',ask);
      await expect(ask.getByRole('textbox',{name:'Context preview'})).toHaveValue(/First putt distance coverage/);
      expect(await ask.getByRole('textbox',{name:'Context preview'}).inputValue()).not.toContain(course);
      await close(ask);
      await press('Why this focus');
      await expect(d('Focus rationale')).toBeVisible();
      await close(d('Focus rationale'));
      await press('Recap');
      await press('Prepare recap',d('Recap'));
      await expect(d('Recap').getByRole('button',{name:/^(Copy|Share) recap$/})).toBeVisible();
      await close(d('Recap'));
      await press('Quick note');
      const q=d('Quick note');
      await q.getByRole('textbox',{name:'Note',exact:true}).fill('Hole 3, scored 5 and took two putts. No GIR.');
      await press('Prepare draft',q);
      await expect(h('Review draft',q)).toBeVisible();
      await shot('extra-focus','draft');
      await close(q);
    });
    await check('Settings: Favorite persistence, Intelligence off, custom template, PDF, Storage, Install',async()=>{
      await recover('Settings');
      await press(/^Favorite routines/);
      const f=d('Favorite routines');
      const fav=f.getByRole('checkbox',{name:'Putting ladder'});
      await interact(fav);
      await expect(fav).toBeChecked();
      await close(f);
      await p.reload();
      await press(/^Favorite routines/);
      await expect(fav).toBeChecked();
      await close(f);
      await press(/^Intelligence Off/);
      const ai=d('Intelligence');
      await expect(ai.getByRole('switch',{name:'Use AI'})).not.toBeChecked();
      await expect(ai.getByRole('combobox',{name:'Provider',exact:true})).toHaveValue('gemini');
      await close(ai);
      await press('Templates');
      await press('New Template',d('Templates'));
      const e=d('Stat template');
      await e.getByLabel('Template Name').fill('Approach worksheet');
      await e.getByLabel('Label',{exact:true}).fill('Carry');
      await e.getByLabel('Unit (optional)').fill('yd');
      await press('Save Template',e);
      await expect(d('Templates').getByText('Approach worksheet')).toBeVisible();
      await close(d('Templates'));
      await press('Print stat sheet');
      const pdf=await download('Download PDF',d('Printable stat sheet'),'stat-sheet.pdf');
      expect(pdf.subarray(0,4).toString()).toBe('%PDF');
      await close(d('Printable stat sheet'));
      await press('Storage info');
      await expect(d('Storage info').getByText(/Records stay on this device/)).toBeVisible();
      await close(d('Storage info'));
      await press('Install Pin');
      await expect(d('Install Pin').getByText(/Open Pin once online/)).toBeVisible();
      await close(d('Install Pin'));
    });
    await check('Data: CSV and XLSX exports; JSON backup download; CSV preview/import/dedup; restore removes import',async()=>{
      await recover('Settings');
      await press('Export');
      const exported=d('Export');
      const csv=await download('CSV',exported,'records.csv');
      expect(csv.toString()).toContain(course);
      const xls=await download('XLSX',exported,'records.xlsx');
      expect(xls.subarray(0,2).toString()).toBe('PK');
      await close(exported);
      await press(/^Backup & restore/);
      const backup=d('Backup & restore');
      const raw=await download('Download Backup',backup,'backup.json');
      const parsed=JSON.parse(raw.toString());
      expect(parsed.data.rounds.length).toBe(3);
      await close(backup);
      const importSheet=d('Import');
      const buffer=Buffer.from('Course,Date,Tee,Holes,Hole,Par,Score,Putts,Fairway\nWillow Bend Test Course,2025-06-01,White,9,1,4,5,2,hit\n');
      for(const message of ['Imported 1 rounds; skipped 0 duplicates.','Imported 0 rounds; skipped 1 duplicates.']){
        await press('Import');
        await importSheet.getByLabel('CSV or XLSX File').setInputFiles({name:'synthetic.csv',mimeType:'text/csv',buffer});
        await expect(importSheet.getByText('Willow Bend Test Course · 2025-06-01 · 1 holes')).toBeVisible();
        await press('Import Rounds',importSheet);
        await expect(p.getByText(message,{exact:true})).toBeVisible();
      }
      await nav('Journal');
      await expect(b(/Willow Bend Test Course/,p.locator('.journal-list'))).toBeVisible();
      await nav('Settings');
      await press(/^Backup & restore/);
      await backup.getByLabel('Pin JSON Backup').setInputFiles({name:'synthetic-backup.json',mimeType:'application/json',buffer:raw});
      await press('Replace local data with backup',backup);
      await expect(p.getByText('Backup restored.',{exact:true})).toBeVisible();
      await shot('extra-data','restored');
      await nav('Journal');
      await expect(b(/Cedar Hollow Links/,p.locator('.journal-list'))).toBeVisible();
      await expect(b(/Willow Bend Test Course/,p.locator('.journal-list'))).toHaveCount(0);
    });
    await check('Tournament recorder hides stats and Focus pauses',async()=>{
      await recover('Home');
      await showRoundSetup();
      await setup.getByRole('textbox',{name:'Course Name'}).fill('Harbor Dunes Test Course');
      await press('9',setup);
      await setup.getByRole('checkbox',{name:'Distraction-free tournament mode'}).check();
      await score(1,'par').fill('4');
      await press('Start Round',setup);
      await expect(full.getByText('Tournament mode',{exact:true})).toBeVisible();
      await expect(full.getByRole('group',{name:'Fairway result'})).toHaveCount(0);
      await expect(full.getByRole('group',{name:'Green in Regulation'})).toHaveCount(0);
      await press('Set 4 strokes',full);
      await waitSaved();
      await press('Close round',full);
      await nav('Journal');
      await expect(b(/Harbor Dunes Test Course/,p.locator('.journal-list'))).not.toContainText('4 strokes');
      await nav('Home');
      await interact(l(/Choose a focus|Open Focus/));
      await expect(p.getByText('Focus pauses while a tournament round is being recorded.')).toBeVisible();
      await shot('extra-tournament','focus-paused');
      await interact(l('Back to the round'));
      await expect(full.getByRole('spinbutton',{name:'Strokes on this Hole'})).toHaveValue('4');
      await press('Close round',full);
    });
    await check('Global search routes to a matching scorecard',async()=>{
      await recover('Home');
      if (mobile) await p.keyboard.press('Control+k'); // no visible global Search on mobile
      else await press('Search');
      const global=d('Search Pin');
      await global.getByRole('searchbox').fill('Cedar');
      await press(archived,global);
      await expect(h(archived)).toBeVisible();
      await press('Back',p.locator('.play-review'));
    });
    await check('Practice routine authoring: add two drills, edit, duplicate and delete',async()=>{
      await recover('Practice');
      await press('New routine');
      await press(/^Putting ladder/,d('Add a drill'));
      const create=d('New routine');
      await press('Add drill',create);
      await press(/^Lag putting/,d('Add a drill'));
      await create.getByLabel('Name',{exact:true}).fill('Two-drill green combine');
      await press('Save routine',create);
      let detail=p.getByRole('article',{name:'Two-drill green combine'});
      await expect(detail.getByRole('heading',{name:'Lag putting'})).toBeVisible();
      await press('Edit',detail);
      const edit=d('Edit routine');
      await edit.getByLabel('Name',{exact:true}).fill('Green combine A');
      await press('Save routine',edit);
      detail=p.getByRole('article',{name:'Green combine A'});
      await expect(detail).toBeVisible();
      await press('Duplicate',detail);
      await create.getByLabel('Name',{exact:true}).fill('Green combine B');
      await press('Save routine',create);
      const copy=p.getByRole('article',{name:'Green combine B'});
      await expect(copy.getByRole('heading',{name:'Lag putting'})).toBeVisible();
      await press('Delete',copy);
      await press('Confirm delete',copy);
      const list=p.getByRole('region',{name:'Routines'});
      await expect(b(/^Green combine B/,list)).toHaveCount(0);
      await expect(b(/^Green combine A/,list)).toBeVisible();
    });
    await check('Landing demo opens and does not enter personal Journal',async()=>{
      await recover('Journal');
      const entries=p.locator('.journal-list .journal-activity strong').filter({hasText:/./});
      await expect(b(/Cedar Hollow Links/,p.locator('.journal-list'))).toBeVisible();
      const before=await entries.allTextContents();
      await p.goto(url); // open the public entry page again without clearing app data
      await interact(l('Try the demo'));
      await expect(h('Demo Scorecard')).toBeVisible();
      await expect(h('Game Trends')).toBeVisible();
      await expect(p.getByRole('slider',{name:'Select Round on Chart'})).toBeVisible();
      await nav('Journal');
      await expect(b(/Cedar Hollow Links/,p.locator('.journal-list'))).toBeVisible();
      await expect(entries).toHaveText(before);
    });
    await check('Manual saved-course setup, partial order and custom stat field',async()=>{
      await recover('Home');
      await press('Record a round');
      await setup.getByRole('combobox',{name:'Use a Saved Course'}).selectOption({label:course});
      await expect(setup.getByRole('textbox',{name:'Course Name'})).toHaveValue(course);
      await press('Partial',setup);
      await setup.getByRole('combobox',{name:'Starting hole'}).selectOption({label:'4'});
      await setup.getByRole('combobox',{name:'Holes to play'}).selectOption({label:'2'});
      await setup.getByRole('combobox',{name:'Stat Sheet'}).selectOption({label:'Approach worksheet'});
      await expect(score(4,'par')).toHaveValue('5');
      await press('Start Round',setup);
      await expect(h('Hole 4',full)).toBeVisible();
      await expect(b('Go to hole 5, not entered',full)).toBeAttached();
      await expect(b('Go to hole 6, not entered',full)).toHaveCount(0);
      await press('Set 5 strokes',full);
      await press('More',full);
      await d('More').getByRole('spinbutton',{name:/Carry/}).fill('166');
      await close(d('More'));
      await waitSaved();
      await press('Next hole',full);
      await expect(h('Hole 5',full)).toBeVisible();
      await press('Set 4 strokes',full);
      await press('Finish round',full);
      await expect(completed.getByRole('region',{name:'Round summary'})).toContainText('2 holes played');
      await press('Done',completed);
    });
  }
}
await browser.close();
replay?.close();
if (results.some(x=>x.blocker || x.exploration.some(y=>y.result==='failed'))) process.exitCode=1;
