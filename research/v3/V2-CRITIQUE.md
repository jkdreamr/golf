# Pin V2 critique

**Revision audited** `e42409b7560efa50685ebe900a5c574e52e71d10`

**Verdict.** Keep the fast paths and cut the choices surrounding them. Essential scoring already works in three presses. Starting a saved course from Home takes two, yet the same setup also edits the course and configures the round. V3 should give golfers three places to go: Play, Practice and History.

## Measured workflows

**Method.** Ran `npm i` and `npm run dev` from the pinned revision. Linux Playwright WebKit used a 390 × 844 touch viewport and a 1440 × 900 mouse viewport. Fresh browser contexts used light system appearance. Two synthetic nine-hole rounds were created through the same UI that golfers use. The recent course, Maple Brook Golf Club, had a saved White tee and known pars. Cedar Hollow Links was the older record. Each row defines its own starting screen.

Count a trusted pointer-down as one tap or click. Keyboard events are separate. Time runs from the first input through the verified end state and two animation frames. The trace also records time from the ready screen and the complete event sequence. Screenshots and fixture setup are outside timing. Scripted timings exclude reading, discovery, mobile keyboard and on-course use. Locator actions can scroll elements into view. [Playwright emulation](https://playwright.dev/docs/emulation) · [Playwright WebKit](https://playwright.dev/docs/browsers#webkit)

**Verified in WebKit 27.2.** Each time is one run at the stated width. The numbers measure the scripted interaction path, including its app response.

| Workflow and timed route | 390 taps / time | 1440 clicks / time |
| --- | ---: | ---: |
| **Start a saved round** · Home → Record a round → Maple Brook quick start → live Hole 1 with White tee | 2 / 447 ms | 2 / 449 ms |
| **Record an Essential hole** · Untouched Hole 1 → 5 strokes → 2 putts → Next hole. Values persisted and optional fields stayed blank after reload. | 3 / 141 ms | 3 / 120 ms |
| Essential with optional stats · Untouched Hole 2 → 4 strokes → 2 putts → Fairway Hit → GIR Yes → Next hole. All four values persisted after reload. | 5 / 235 ms | 5 / 235 ms |
| **Finish a round** · Finish-enabled Hole 9 → Finish round → summary shows nine holes and 38 strokes | 1 / 59 ms | 1 / 75 ms |
| **Start practice** · Practice library → Putting ladder → Start → first attempt ready | 2 / 107 ms | 2 / 106 ms |
| **Find a past round** · Journal → Search History → type “Cedar” → open the matching nine-hole scorecard | 2 + 5 keydowns / 105 ms | 2 + 5 keydowns / 105 ms |
| **Change a setting** · Settings → Appearance → Dark. Selection, theme and preference verified. Dark remained after reload. | 2 / 330 ms | 2 / 428 ms |

[Raw event traces](v2-critique/pin-v2-traces.json) · [WebKit walkthrough script](v2-critique/pin-v2-webkit.mjs)

To rerun from the repository root with Playwright WebKit installed, run `npm run dev -- --host 127.0.0.1 --port 4178 --strictPort` in one shell and `PIN_OUT="$(mktemp -d)" node research/v3/v2-critique/pin-v2-webkit.mjs` in another.

The practice, history and appearance measurements start within their destination. Starting on Home adds a single navigation press to each tested route. The selected history fixture was already visible before typing. Opening a visible row skips the search field and query. Search was exercised to verify it actually narrows the results before opening the scorecard.

### Screenshots

| V2 screen | 390 WebKit | 1440 WebKit |
| --- | --- | --- |
| Start round setup. Quick start and the longer form share one sheet. | [Phone](v2-critique/390-01-start-round-setup.png) | [Desktop](v2-critique/1440-01-start-round-setup.png) |
| Round options in the same setup sheet. | [Phone](v2-critique/390-01-start-round-setup-options.png) | [Desktop](v2-critique/1440-01-start-round-setup-options.png) |
| Untouched Essential hole. Score, putts, Fairway and GIR all appear before Next hole. | [Phone](v2-critique/390-02-essential-hole-before.png) | [Desktop](v2-critique/1440-02-essential-hole-before.png) |
| Round complete. The nine-hole total is visible in the summary. | [Phone](v2-critique/390-03-finish-round-after.png) | [Desktop](v2-critique/1440-03-finish-round-after.png) |
| Practice library. Desktop preselects Club gapping. | [Phone](v2-critique/390-04-start-practice-before.png) | [Desktop](v2-critique/1440-04-start-practice-before.png) |
| Journal before search. The target round is already in the timeline. | [Phone](v2-critique/390-05-find-past-round-before.png) | [Desktop](v2-critique/1440-05-find-past-round-before.png) |
| Dark selected in the separate Appearance sheet. | [Phone](v2-critique/390-06-change-setting-after.png) | [Desktop](v2-critique/1440-06-change-setting-after.png) |
| Game source actions and metrics inspector. Captured by the built-PWA suite at 1440 × 950. | | [Desktop](v2-critique/1440-game-source-actions.png) |

### Additional verification

Ran the base's existing browser suite against a locally built PWA as a separate check. The Desktop Safari light project used 1440 × 950 and the iPhone 15 light project used 390 × 844. **86 tests passed and four were skipped.** This included service-worker offline reload, demo isolation, multi-drill practice with snapshot recovery, batch entry and editing, game filters and source inspection, tournament protections, XLSX mapping and deduplication, and the existing axe and overflow assertions. The separate iPhone 15 standalone simulation passed onboarding and round recovery after closing and reopening the page. Native installation, OS chrome and physical course use remain unverified. [Browser projects](../../playwright.config.ts) · [PWA and data tests](../../tests/pin.spec.ts) · [Practice tests](../../tests/practice.spec.ts) · [Standalone simulation](../../tests/foundation.spec.ts)

The dev-server walkthrough also passed 12 untimed checks at each width.

- Play covered the manual saved-course path, a two-hole partial round from Hole 4, a custom stat, spreadsheet paste and undo, classification, round notes, Signature download and tournament privacy.
- Practice covered the Record chooser, pause and resume, batch entry, attempt edit and deletion, history and routine authoring with two drills. Journal covered composing, filtering and opening a note.
- Game covered chart filters, a metric target and navigation to a source scorecard. Focus covered setting a goal, reviewing its rationale and recap, drafting a Quick note locally and pausing during tournament play.
- Settings covered favorite persistence, a custom template, disabling Intelligence, the printable stat sheet, storage and install instructions. Data covered CSV and XLSX export, CSV preview and deduplication, and restoring a JSON backup. Global search opened the expected scorecard. The public demo left the personal Journal entries unchanged.

The walkthrough used the built-in local intelligence path. The proposal below treats physical use, broader import formats and the alternate navigation as open design questions.

## What needs to change

### P0 · Put the frequent work first

**Starting a familiar round is quick only if the golfer knows which route to take.** The Home button opens setup directly. The persistent Record button inserts “What are you recording?” before opening the same setup. Within setup, a recent-course row starts recording immediately, while selecting that same course in “Use a saved course” fills a form. That picker includes the courses already shown in the recent rows. The sheet simultaneously shows a course-name field, hole length, starting hole and entry method. “Round options” and the open course card add tees, location, stat sheet, classification, tournament mode and up to 36 par and yardage fields. These are valid inputs for a course editor. They are a poor default view for starting a round. [Setup and quick-start logic](../../src/app/play/index.tsx) · [Global Record chooser](../../src/main.tsx)

**Essential contains a short route and a long screen.** Direct score and putt buttons are good. Essential also presents a score spinbutton, two score steppers, separate next-hole actions and eligible Fairway and GIR controls. The More sheet adds another exact-putts input. At 390 × 844 the putt buttons are roughly halfway down the screen, while Next hole is at the bottom. The intervening space makes a three-tap route more work for one thumb than the count suggests. Bring the essential controls together near the footer. Keep one primary advance control and one compact hole strip for jumping back. Move exact counts and optional stats behind deliberate expansion. Keep Undo visible after a write and restore the correct hole after interruption. [Recorder controls](../../src/app/play/hole-entry.tsx) · [More sheet](../../src/app/play/index.tsx)

**Closing, finishing and leaving need different labels and destinations.** The recorder's close icon exits while keeping the round active. Label that action “Pause.” The last hole's footer can finish immediately. An early finish is a button in More near the optional stats and Spreadsheet. Keep the one-press finish for a fully scored round. Offer an explicit “Finish early” action with a count of scored and blank holes before completion. Leave the blanks intact. “Done” on the summary should lead to the saved round in History. The recorder must surface any blocked save before leaving. [Round finish and close paths](../../src/app/play/index.tsx) · [Route composition](../../src/main.tsx)

**“Recorded” can misstate completion.** Source inspection shows that a putt count or note alone marks a hole as played and advances the visible progress count. The same flag enables finish. “Putts exceed strokes” warns without blocking live completion, while spreadsheet bulk paste rejects the same conflict. Journal uses the card's stored length in its row subtitle, so a partial round stored against an 18-hole card can read “18 holes.” V3 needs distinct progress for scored holes, holes with other observations and planned holes. Reconcile score and putt errors before finish, with a consistent path to clear an invalid field. Show played or scored length on the history row. [Hole persistence](../../src/data/rounds.ts) · [Live progress](../../src/app/play/hole-entry.tsx) · [Bulk paste](../../src/app/play/spreadsheet.tsx) · [Journal labels](../../src/app/journal/index.tsx)

### P1 · Give every object one home

| Object | What V2 exposes | V3 change |
| --- | --- | --- |
| Active session | A global resume control, an in-progress list on Home and separate entries on Game or Practice. | One global resume control outside the active workspace. Show other unfinished sessions on the matching tab. |
| Practice routine | Home can start a favorite directly. Its general practice CTA and the Record chooser both open the library, where opening a routine and starting it are separate. Practice and Settings both manage favorites. | Put a labeled start action on the pinned routine. Open details or customization from the routine name. Keep favorite management with routines. |
| Completed record | Home has separate latest-round and recent-activity entry points. Journal already unifies records. Game has chart sources and Practice has its own history, recent sessions and bests. | Give each round or session one canonical detail page. Chart sources and comparisons link to it. Keep one last result on the relevant tab. Use History for the full archive. |
| Notes, goals and next drill | Journal has a typed entry composer. Focus has Quick note and a goal picker. Game exposes focus and metric targets. Home has a focus card. | One “Add note” composer for typed and plain notes, with optional links to rounds or sessions. Keep one coaching goal and one next drill in Practice. Treat chart targets as measurement settings. |
| Courses, templates and data | Courses is a read-only list reached from Settings. Choosing a saved course and editing its card happen in Start a round. Settings has separate Import, Export and Backup & restore panels. | Manage tee and card details under Play → Courses. Put round templates under Settings → Recording. Group imports, exports and restore under Settings → Data. Keep the restore confirmation and a backup download within reach. |

**Settings is a directory for everything that lacked another home.** Appearance is the only control in its sheet. A single theme change needs Settings → Appearance → Dark. Put the System / Light / Dark selector directly on the Settings screen. Keep the current selection visible. Give the file tools one shared data entry with distinct actions for transfer and backup. Keep the explanation near restore, where it can prevent replacing the wrong records. [Settings directory](../../src/app/home/settings.tsx)

**Desktop has room for a preview. Its default selection still makes a decision for the golfer.** A fresh Practice library shows “Start” for the alphabetically first routine, Club gapping, with 13 clubs at three shots each. Choosing Putting ladder creates a separate selection step. Show a named action such as “Start Putting ladder” beside the chosen routine or favorite. Keep the inspector for protocol and last result. On Game, the main “Open latest chart round” action and inspector “Open scorecard” can lead to the same source. Keep one action per selection on desktop and one on mobile. [Practice default and routine detail](../../src/app/practice/index.tsx) · [Game source actions](../../src/app/game/index.tsx)

**The product can show totals-only rounds, but its file picker cannot import them.** The spreadsheet mapper at this base requires a Hole column and a hole number per row. Round review already recognizes totals-only records. Offer “Round totals” and “Hole scores” before mapping, with a separate preview for each. The import should preserve the facts supplied by the file. [Import parser](../../src/data/spreadsheet.ts) · [Aggregate record view](../../src/app/play/index.tsx)

### P2 · Cut copy and keep context

| V2 text or surface | V3 treatment |
| --- | --- |
| “Your game, on the record.” and “Rounds, practice and notes. All yours, on this device.” on empty Home | Open on Play with “Start round.” Keep “Records stay on this device” in onboarding and Data, where it informs a decision. |
| “What are you recording?” followed by three destinations | Remove the chooser. Use “Start round” in Play, “Start practice” in Practice and “Add note” in History. |
| “View journal” on the latest practice card | Link directly to the session. Use “View session” for the action. |
| “Pick one thing to work on.” below “Choose a focus” | Keep a single “Set goal” entry in Practice. An active goal shows one measurement and a next exercise. |
| “Use a saved course” alongside a Recent list and a separately editable course name | One course list with “Recent,” “All courses” and “Add course.” Each recent row shows the remembered tee and length. Put changed defaults under “Round options.” |
| “Classify as” with a Tournament value and a separate “Tournament mode” checkbox | Use “Round type” for the recorded classification. Label the behavior “Competition mode” and explain the actual effect where it is enabled. Do not imply that it satisfies every competition's rules. |
| “More” in the essential recorder | Use “Hole details” for optional measurements. Keep round-level actions in the round menu. |

Use white and `#F2F2F7` in light mode and black and `#1C1C1E` in dark mode. Reserve color for the primary action, selection, score outcome and warnings. Make numeric and action controls usable with one thumb and a 44 × 44 CSS px design target. Let labels carry the meaning in sunlight and with reduced color perception. [Apple Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)

## Proposed V3 navigation

| Destination | First screen | One level deeper |
| --- | --- | --- |
| **Play** | Resume or start a round. Show the last-used course with tee and length. | Other saved courses, course editing, round options and past-round entry. Inside a session, show the recorder, scorecard and finish actions. |
| **Practice** | Resume or start a pinned routine. Show the current goal only when set. | Routine library, editor, drill results and evidence for the goal. Put advanced drill settings and comparisons with the records they use. |
| **History** | Visible “Timeline” and “Trends” views. Open in Timeline with search and All / Rounds / Practice / Notes filters. | Canonical record details and secondary analytics. Desktop can keep the contextual inspector and richer filter tools. |
| **Settings** | One persistent entry from these three main screens. Appearance inline. | Recording, Data, and Install & storage. Keep optional intelligence, if retained in the prototype, in the context where the user explicitly requests it. |

Use the same destinations on mobile and desktop. The phone gets three labeled tabs and a compact resume control. Desktop gets a sidebar for the same destinations plus a detail pane scoped to the selected record. Keep deep links and route old links to the matching V3 record or view. Three persistent tabs correspond to three top-level sections. [Apple Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars)

Keep scorecard editing and bulk paste after a round. Keep round-specific Signature art on the summary and its export action. Move secondary chart metrics, period comparisons and club profiles under Trends. Keep goal evidence and Adaptive Scorecard approval with the relevant goal. Put experimental scenarios deeper under Trends and defer Pin Lab until Play and Practice are predictable. Local deterministic readings should carry core insights. Move Quick note into the common composer as an optional draft tool, with explicit review before it changes records. If the copy-and-open ChatGPT handoff is retained, keep an explicit preview and user copy. Core V3 requires zero provider calls, paid APIs, map services or API keys. [Pin Intelligence decisions at base](../../docs/v2/ASK-PIN.md) · [OpenAI hosted app eligibility](https://developers.openai.com/siwc/token-sharing-open-source) · [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)

### V3 acceptance targets

These are proposed interaction budgets. Use the same counting convention and starting state as the V2 walkthrough when testing the prototype. Both widths get the same upper bounds.

| Workflow | Target | Route to test |
| --- | ---: | --- |
| Start a round at a saved course | 1 press for the last-used course from Play. 2 for another saved course. | Tap “Play [course]” or use “All courses” → course. Show the selected tee and length before the player commits. |
| Record an Essential hole | 3 presses with score and putts. 2 for score only. | Strokes → putts → “Next hole.” Time target ≤5 seconds for a typical score and putt count in a task test with golfers. |
| Finish a round | 1 press on the last scored hole. 2 to finish an incomplete round. | “Finish round” → summary. For a partial record, “Finish early” → confirmation with scored and blank counts. |
| Start practice | 2 presses from Play for the pinned routine. 3 for a different routine. | “Practice” → “Start [routine].” For a different routine, select a row and use its Start action. |
| Find a past round | 2 presses when visible. 3 plus query entry when searching. | “History” → record. For an older record, “History” → search field → match. |
| Change appearance | 2 presses from any main screen. | “Settings” → “Dark.” Apply immediately and verify persistence after reload. |

## What V3 must preserve

- Keep local player records and imported personal files apart from any public geographic data. This critique uses synthetic golf records and proposes no geographic integration or GPS accuracy claim.
- Preserve unknown values, zeros and recorded misses independently. Never derive GIR from score alone. Keep opportunity counts and sample sizes with advanced metrics.
- Preserve existing IDs, 9-hole and partial rounds, aggregate records, historical template fields, immutable practice snapshots and JSON backup compatibility. Never turn imported round totals into hole facts.
- Keep tournament restrictions in force even when changing navigation. Verify a reload on an active tournament round and ensure hidden analysis stays hidden from linked screens.

[V2 data and route contracts](../../docs/CONTRACTS.md) · [Statistic definitions](../../STATISTICS.md) · [V2 brief](../../docs/v2/BRIEF.md) · [V2 addendum](../../docs/v2/BRIEF-ADDENDUM.md)
