# Pin V2 product rescue: foundation proposal

**Approved for Phase 1:** Direction A (Yardage Book) with Direction B’s desktop source-record inspector. Use sentence-case secondary labels, brand contours only on launch/landing/onboarding/empty/completion surfaces, a deterministic hole-derived Round Signature, and a compact desktop workstation. Standalone mobile launch, onboarding and active-session recovery are first-class. Retain offline-first React/TypeScript/Vite/Dexie, local static assets and existing Pages infrastructure. No backend, tracking, subscriptions or external I/O during golf use. Current route and file ownership contracts are in `/home/ubuntu/repos/golf/docs/CONTRACTS.md`.

## Product map

| Route | Responsibility / back behavior |
|---|---|
| `/` | Marketing; separate mobile interactive field demo and desktop scorecard-to-analytics story. |
| `/#home` | Actual application and manifest start URL. New mobile: Record first, Practice and sample immediately; desktop: demonstrate and import first without hiding Record. Returning users see activity and resume, never repeat onboarding. |
| `/#game` | Desktop analytical plot/table and contextual inspector; mobile reading/filter sheet. Validated optional URL params for metric/date/filter/record context, not free-text user data. |
| `/#practice`, `/#practice/session/:id`, `/#practice/routine/:id` | Library/history and direct entity views. Resume based on session snapshot. |
| `/#journal`, `/#journal/entry/:id` | Unified typed history, query/filter state and direct entry route. |
| `/#record`, `/#record/:roundId`, `/#round/:roundId` | Quick action picker, authoritative live recorder, read-only review by default. Missing or unfinished entities recover safely. |
| `/#courses`, `/#data`, `/#data/import`, `/#settings` | Courses and tees, import/export/backup, preferences. Keep old hash aliases; deep links resolve offline. |
| `/#demo` | Separate `pin-demo` Dexie database following app IA; never uses personal add/edit commands. |

Global desktop keyboard action and mobile Record tab open the quick picker. On application routes, an active-session mini-player shows the freshest unfinished round or practice and resumes directly; a count/secondary picker provides access when several exist. It yields to full-screen recording, never covers the focused element, and is not rendered on marketing or demo. Scroll/filter state is route-keyed; back from detail restores its source rather than a new empty destination. Session close is pause, not completion. Settings and drill sheets have their own focus restoration, and browser back closes route-backed overlays.

## Persisted model and migration

Current `PinDatabase` at `src/data/database.ts` has v1–2 with rounds, course/tee definitions, routine/attempt IDs, journal and settings; backup has validators and a single atomic replace path in `src/data/backup.ts`. Freeze prior migration logic. Lead owns new types, schema, backup version/codecs and all fixture compatibility.

- **Round facts:** discriminated record by source. Preserve existing `Round` storage as `detailKind: "holes"` with original identity, per-hole nullable stats, classification, snapshots and dates. Introduce `aggregateRounds` table keyed by stable ID, with course/tee references plus text snapshots, local recorded date, optional time, known hole count and provenance. Aggregate stores typed round totals and named opportunities, not dummy holes, and may preserve unmapped metadata. Analytics consumes a typed fact adapter that carries amount, unit, denominators and quality. Scorecards are not shown for aggregate-only records; they have an explicit summary detail.
- **Courses:** retain IDs and typed tee snapshots; all pars and yardages nullable. Introduce stable layout metadata/segments only when explicitly selected; no backfill of pars or created hole scores. Existing 9/18 records maintain numbering; partial tracks played holes, not a fabricated full round. Mutations distinguish untouched from explicit clear on every tee field. Keep round snapshots independent of later edits.
- **Practice:** add ordered immutable session snapshot with routine ID/revision, cloned drill definitions, targets, units, scoring protocol, sequence seed if needed, plus persisted progression cursor/state. Attempts keep stable IDs and drill IDs. Historical comparable key compares protocol/targets/units, not only routine name. Backfill only when a historical protocol can be reasonably reconstructed: tag a current-routine copy as `legacy-inferred`; missing or incompatible settings remain explicitly unknown, no leaderboard comparison, attempts still viewable/exportable. New sessions always use a session-owned snapshot. Old resume handlers must not silently switch target. Decide whether to allow a manual legacy-resume review or finish as logged before implementing the upgrade.
- **Journal:** extend existing kinds with `swing-thought` and `goal`, retaining note/lesson/equipment and prior round/practice rows and links. Optional references use typed entity IDs; derived timeline entries do not duplicate or overwrite user notes. Imported rounds and notes with missing sources remain readable.
- **Backup and imports:** versioned payload including aggregate rounds and snapshots, deterministic upgrade and validated graph before any replace. Retain v1/v2 reads; preserve source strings for unfamiliar legacy fields where possible. Split parsing, mapping, validation and preview from transactional application; row-level warnings retain data; show unresolved duplicate conflicts. Use ID first, scoped normalized legacy keys where needed, and do not collapse distinct same-day identified rounds. CSV formula-injection protection remains. Preview cancellation writes nothing.
- **Migration sequence:** seed v1/v2 fixtures with null/false/zero, partial and tournament rounds, timestamps, legacy routine edits/deletions, custom IDs/units and user text; upgrade in one Dexie version transaction, assert IDs/counts and original observable values; re-export and restore in clean browser. Test interrupted upgrade/transaction abort and reopen. Rollback planning: old bundles may not open a newer Dexie schema; test forward-compatible read/recovery or release a bridge build before v3, and document safe backup import rather than promising lossless runtime downgrade.

## Route and component contracts

- `AppShell` owns app theme, responsive nav modes, current route, guarded optional overlays, persistent session indicator, update prompts and safe scroll/focus; renders leaf scenes supplied by A–D. `RouteSpec` parse/format is pure and tests round-trip IDs, options and back behavior.
- `RoundSetup` submits explicit source + settings to `startRound(input)`; `LiveRecorder({ roundId, onExit, onFinish })` reads by ID and issues queued typed hole patches; `RoundReview` shows scorecard + optional signature solely from scored, eligible hole facts. `SpreadsheetEditor` uses virtual or scoped rows and a transactional paste preview, mobile row form alternative.
- `PerformanceExplorer` takes route filters + typed read-only facts. `TrendChart({ data, metric, selection, onSelect, onOpenSource })` distinguishes pointer scrub from exact selection and preserves date order, equal timestamps and keyboard access. `Observation` is deterministic output with explanation, evidence record IDs, sample size, denominator, window and optional practice focus; no causal copy.
- `PracticeStudio` validates immutable snapshot on start. Commands `recordAttempt`, `undoAttempt`, `advanceDrill`, `finishSession` persist atomically at session scope; on interruption reload exact cursor and target. Six drill adapters share attempt/results contract, not identical forms.
- `Timeline` reads normalized activities with source links and typed annotations. `ImportWizard` handles mapping, preview, cancellation, progress and re-openable result; data utilities surface storage failure without clearing drafts. Design components only take data and callbacks, not direct DB writes.

## Parallel ownership

| Workstream | Exclusive application ownership | Shared input / dependency |
|---|---|---|
| A: Shell, Home, onboarding and settings | `src/app/home/**`, `src/app/shell/workspace.tsx` | Request any shared tokens, primitives or route changes from the lead. |
| B: Play | `src/app/play/**` | Own course, setup, recording, live spreadsheet, scorecard composition and completion. |
| C: Game and Journal | `src/app/game/**`, `src/app/journal/**`, `src/stats/**` | Own visualization eligibility, source projections and journal workflows. |
| D: Practice | `src/app/practice/**`, `src/practice/**` | Own drill progression and practice models against the shared data contract. |
| Lead integration | All other files, including shared types, data, styles, UI primitives, router/bootstrap and integration fixtures | No concurrent edits to shared files. See `docs/CONTRACTS.md` for the binding split. |

## Delivery gates

1. **Foundation:** validate schema upgrades from real current fixture shapes, atomic backup/import, service-worker navigation and cache update, offline reload and saved records. No mutation on preview/abort/failure. No new dependency or cost unless approved beforehand.
2. **Play:** first basic round under 20s in a measured usability run; saved course 1–3 visible actions; unknown-par 5-stroke/2-putt hole in three direct actions and 5–10s human target. Validate 9/18/partial/front/back/custom/template/tournament, zero/null/false, undo/resume, autosave, and post-round keyboard editing. No false event approval claim.
3. **Practice:** complete, pause and resume a multi-drill routine after the saved routine changes; exact active step and previous attempts survive; complete and undo near limits. Six independently usable protocols, clear measure and eligibility, exact comparison only.
4. **Analysis and history:** denominators/eligible opportunities, filters and chronological sampling, no invented values. Hover/touch/keyboard selection of every round and return to same filter state; practice/round drill-down, goal/notes and imports work without account. Sparse, long history and empty cases verified.
5. **Craft:** 320/390/768/1024/1440/1920, both themes; desktop and mobile compositions measured and visually inspected, 44px critical targets, reduced motion, keyboard/focus/overlay and mobile IME, safe-area and installed PWA on real hardware where possible. Direction chosen from Phase 0; retire overlapping CSS instead of keeping another override layer.
6. **Release:** unit/integration/Vitest, Playwright end-to-end and real inspection/interaction recordings; backup fixture migration and statistics audit are blockers. Preview first, release to current free Pages only on authorization, verify live active asset, offline data and rollback procedure. Keep screenshots, recordings, skill checklist findings and test outputs in persistent QA evidence.
