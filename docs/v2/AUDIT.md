# Pin V2 baseline audit

Baseline `5aece06`, Chromium. Production and local production preview, 390×844 and 1440×950, light and dark, separate clean browser contexts with synthetic data. [Eight run summaries](audit/run.log); [source](audit/run.cjs). Per combination: four short WebM files (`{local,live}-{390,1440}-{light,dark}-{round,practice,game,data}.webm`) plus state PNGs. A [supplement](audit/supplement.cjs) captured a mobile custom template and spreadsheet. Screens prefixed `live-390-light` below have matching matrix siblings unless marked supplemental.

## Timings

Scripted wall-clock from the first interaction to the new state ready, not human reading, decision-making, or real keyboard typing. Input fill and native selection each count as one scripted action, so actual touch counts can be higher. Round scenario is casual and uses an unknown course; saved course starts from the global Record picker. Entry records 5 strokes and 2 putts, then advances.

| Workflow | Actions | Production seconds, min–max | Local seconds, min–max | Proposed |
|---|---:|---:|---:|---|
| First basic nine, from empty Game | 4 | 0.49–0.53 | 0.43–0.54 | Under 20 s in observed human test, no optional fields required |
| Saved course, from Record | 4 | 0.55–0.92 | 0.85–0.95 | 1–3 actions including Record |
| Unknown-par hole, stepper path | 7 | 0.35–0.51 | 0.46–0.51 | Direct numeric choice, putts, Next: 3 actions; target human 5–10 s |

All eight runs completed round autosave/reload/finish, practice resume/finish, demo range and keyboard scrubbing, hole CSV import/export, locally generated versioned JSON restore, and offline HTTP 200 from the service worker. Settings and install UI were exercised in Chromium, not native installation; tournament privacy and XLSX are covered by the baseline automated suite, not every audit recording. Neither migration across versions nor physical-device ergonomics is established by this audit.

## P0: fix before any rescue release

| ID | Finding | Evidence | Direction |
|---|---|---|---|
| 01 | Round totals with no Hole column are not recognized (0 rounds from 1 row); this blocks spreadsheet migration. | [Aggregate CSV](audit/live-390-light-aggregate-import.png), plain CSV fixture in run.cjs | Classify aggregate vs hole sheets, map structure-specific columns and require an explicit preview. Never manufacture holes. |
| 02 | Practice resumption reconstructs the workout from the live routine. A deleted or externally changed routine can leave the historical target unknown; built-in editor prevents editing some active routines, so normal in-app corruption not reproduced. | [Resume recording](audit/live-390-light-practice.webm); `practice.tsx` `resume` and first drill lookup | Immutable per-session protocol and progression snapshot. Preserve unknown legacy targets as unknown. |
| 03 | A routine with multiple configured drills only starts its first. History can contain attempts tied to one drill without representing remaining work. | [Active practice](audit/live-390-light-practice-active.png); `practice.tsx` `routine.drills[0]` and `firstDrill` | Model ordered steps with per-drill completion, undo and session-only snapshots. |

## P1: core usability and interpretation

| ID | Finding | Evidence | Direction |
|---|---|---|---|
| 04 | First-run Game has no genuine onboarding, and `#home` is marketing even after data exists. | [Empty Game](audit/live-390-light-empty-game.png), [Home hash](audit/live-390-light-home-hash.png) | Actual Home with record, drill, import and demo; prioritize record on mobile, migration on desktop. |
| 05 | Setup puts entry mode, location, tee and an open 18-hole card ahead of starting. | [Start round](audit/local-390-light-round-setup.png) | Quick start from a course name/recent preset; everything else progressive. |
| 06 | Unknown-par strokes lose shortcuts. Stepper requires 5 presses for 5, while the editable number invokes the keyboard. | [Unknown par](audit/live-390-light-unknown-par.png), [timing](audit/run.log) | Default numeric 3–8 and a larger-score alternative, independent of par. |
| 07 | Custom stat template doesn't affect the main recorder; its fields are nested in More. | [Custom field](audit/local-390-light-custom-template-more.png) | Template picks essential input groups and ordered extras; tournament privacy always wins. |
| 08 | Saved courses are chosen from a native select embedded in setup, not from a one-tap recent-course list. | [Saved setup in video](audit/live-1440-light-round.webm) | Action sheet with recent course/tee presets and separate management. |
| 09 | Finishing a partial round takes More → Finish rather than a visible exit path. | [Round More](audit/live-390-light-round-more.png) | Keep Next essential, make save-and-exit versus finish explicit on exit or progress end. |
| 10 | Closing a round or drill requires finding its resume entry on the originating surface. | [Round reload](audit/live-390-light-round.webm), [Practice reload](audit/live-390-light-practice.webm) | Persist a mini-player with recent active sessions on every application destination. |
| 11 | Mobile spreadsheet width exceeds the viewport: measured 579px table at 390px. | [Mobile spreadsheet](audit/local-390-light-mobile-spreadsheet.png), [measurement](audit/supplement.log) | Keep the wide keyboard table on desktop; provide row/metric entry directly on mobile. |
| 12 | Native mapping controls appear for almost all columns in a single long modal even when mapped correctly. | [Import](audit/live-390-dark-aggregate-import.png) | Desktop side-by-side file/preview, mobile staged validation; reveal only unresolved mappings first. |
| 13 | Secondary metrics, moving average and their actions sit behind a dialog over the chart. | [More metrics](audit/live-1440-dark-game-more.png) | Keep metric and smoothing changes beside the plot, inline with keyboard controls. |
| 14 | Range choices have no visible course/tee/length/type filters, and course comparisons are separately hidden. | [Game](audit/live-1440-light-game-chart.png), `PerformanceExplorer` | Desktop filter rail and contextual comparison pane; native-style filter sheet with visible chips on mobile. |
| 15 | Selecting a chart point updates the reading but offers no direct link to the source round. | [Single round cursor](audit/live-1440-light-game-chart.png) | Actionable highlighted point detail opening canonical round route. |
| 16 | A practice-only history does not make empty Game useful; practice resume, history and personal records stay segregated. | [Empty Game](audit/live-390-light-empty-game.png), [Practice list](audit/live-390-light-practice-list.png) | Home prioritizes actual recent activity; Game shows eligible practice trends. |
| 17 | Journal creation is behind Record and offers no goal or swing-thought kind. | [Composer](audit/live-390-light-journal-composer.png); `JournalKind` | Journal-local Add action and typed entries with optional record references. |
| 18 | App install instructions sit below Settings → Storage info → Install, and manifest starts at marketing root. | [Install](audit/live-390-light-install.png), `vite.config.ts` manifest | Contextual install action, manifest app entry, verify standalone separately. |
| 19 | The v4 mobile and desktop experiences still share recorder and modal layouts verbatim: desktop exposes neither whole-table editing context nor sidecar. | [Desktop round](audit/live-1440-dark-round.webm), [mobile round](audit/live-390-dark-round.webm) | Distinct workstation and field instrument shells with shared domain commands. |
| 20 | Course modification is implicit in the round setup path; no independent course workspace is exposed. | [Setup and saved course](audit/live-1440-light-round.webm), [Settings](audit/live-1440-light-settings.png) | Dedicated Courses tools for tee cards, explicit edit/clear and recent presets. |
| 21 | Journal only shows history; notes aren't visibly connected to chart selection or practice context. | [Journal](audit/live-390-light-journal.png), [Game](audit/live-1440-light-game-chart.png) | Shared typed timeline, annotations, and links back to evidence. |

## P2: polish and architecture

| ID | Finding | Evidence | Direction |
|---|---|---|---|
| 22 | Partial round completion offers a scorecard but no visual signature or quick read of what was entered versus skipped. | [Completion](audit/live-390-light-round-complete.png) | Show played count, then scorecard-derived optional signature that excludes missing data. |
| 23 | Routines have no direct favorite/last-used path in the list; first drill/target is promoted as the routine identity. | [Practice list](audit/live-390-light-practice-list.png) | Surface repeat/favorites and honest count of steps. |
| 24 | Practice completion stops at Done rather than pointing to a comparable prior session or a repeat action. | [Practice completion](audit/live-390-light-practice-complete.png) | Compare exact snapshot-compatible results and let users repeat protocol. |
| 25 | Export and backup are in separate modal trees; difference between migration export and full backup is not explained until opening each. | [Settings](audit/live-1440-light-settings.png), [data flow](audit/live-1440-light-data.webm) | Make data ownership a dedicated surface with export vs backup intent and restore status. |
| 26 | Marketing puts two demo surfaces next to each other rather than telling one round-to-insight story. | [Wide hero](audit/live-1440-light-home-hash.png), [narrow hero](audit/live-390-light-home-hash.png) | Separate mobile and desktop compositions using a single data-backed narrative. |
| 27 | CSS generations compete: base chart sets stroke in `app.css`; scoped and unscoped rules in `v3.css` then reset and restyle. | [Game](audit/live-1440-light-game-chart.png); `src/styles/{app,v3}.css` | Consolidate shared tokens and owner-scoped component CSS, then retire old styling per migrated route. |
| 28 | Existing accessibility/flow assertions pass without catching the 7-action unknown-par path, empty first-run Game or lack of aggregate import. | [Run timings](audit/run.log), [empty](audit/live-390-light-empty-game.png), [aggregate preview](audit/live-390-light-aggregate-import.png) | Add task-level time/action budgets, seeded corpus acceptance, video/visual reviews and a physical device pass. |

IDs 08–12, 15, 17–21 and 22–26 are additional discoveries beyond the brief's known list. Code-supported findings identify their code evidence explicitly; audit is not a claim that every edge case was reproduced.
