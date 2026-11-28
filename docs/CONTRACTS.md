# Pin foundation contracts

Direction: Yardage Book, with the Flight Line desktop source-record inspector. Keep data surfaces free of decorative contours. Use sentence-case labels, explicit recorded denominators, and quiet secondary text. The shell is intentionally a remount of the existing workflows; the four streams own the next iteration.

## Palette and materials

Use `src/styles/tokens.css`. Light uses white for `--canvas`, `--surface` and `--surface-raised`, with `--surface-muted` (#F2F2F7) for groups. Dark uses black, #1C1C1E groups, and #2C2C2E raised surfaces. Label, separator, selection and contour tokens are neutral. Blue is the one brand accent, reserved for primary actions via `--action-*`; `--accent*` tokens are neutral interaction states, not decorative color. Use `--positive` for progress, greens and improving trends, `--negative` for errors and declining trends, and `--warning` for cautions. `--score-under` and `--score-over` are blue and red; keep signed values and standard scorecard outlines so meaning never depends on hue.

Use the glass material only on controls and floating chrome. Keep chart and scorecard surfaces solid; use a solid fallback for reduced transparency and forced colors.

## Routes and navigation

`useRoute()` reads the hash and reacts to history traversal. `routeHref(page, params?)` encodes a route. `src/main.tsx` is the only route composition point.

| Link | Behavior |
| --- | --- |
| `/` | Public landing. Standalone display mode opens Home instead. Manifest start URL is `/#home`; manifest ID remains `/`. |
| `/#home`, `/#game`, `/#practice`, `/#journal` | Main canvases. |
| `/#focus` | Local goals, evidence and targeted practice. Open from Home or Search. |
| `/#record`, `/#record?round=<id>`, `/#record/<id>` | Start round, or open an existing round directly. Completed rounds never reopen as live entry. |
| `/#round/<id>`, `/#journal?round=<id>`, `/#game?round=<id>` | Open a round from its source context. Aggregate rounds show totals only. |
| `/#journal?annotate=<round-id>`, `/#journal?entry=<id>`, `/#journal?session=<id>` | Compose an annotation on a completed round, or inspect a saved note or practice result. |
| `/#practice?session=<id>`, `/#practice/session/<id>` | Resume an unfinished practice session from its saved data. |
| `/#courses`, `/#data`, `/#settings` | Courses listing, Settings and its legacy alias. Import/export/backup sheets remain mounted in Settings during foundation. |
| `/#demo`, `/#demo?round=<id>` | Read sample rounds from the isolated demo DB; no personal writes. |

Desktop: sidebar, canvas, persistent source inspector. Tablet: compact navigation rail plus canvas. Mobile: five-position tab bar with center Record and the most recently updated active session above it. Return to the app after a process restart and resume from the mini-player; if the browser restores a record URL, the record opens directly. Keyboard: ⌘K/Ctrl+K search; R record; H/G/P/J navigate when not typing or in a modal.

## Shared component APIs

| Source | API |
| --- | --- |
| `src/app/ui/primitives.tsx` | `Button(tone, ...buttonProps)`, `Tile(selected, ...buttonProps)`, `NumberPad(label, values, value, onChange)`, `Segmented(label, options, value, onChange)`, `List(label?, children)`, `InsetGroup(label?, children)`, `Stat(label, value, detail?)`, `Skeleton(label?)`, `Toast(children, onDismiss?)`, `EmptyState(title, children?, action?)`. |
| `src/app/ui/sheet.tsx` | `Sheet(title, onClose, className?, children)` uses a native modal, escapable and dismissible through its handle or close button, restoring focus when possible. `Dialog` is the existing alias. |
| `src/app/ui/chart.tsx` | `Chart` receives chronological `ChartDatum[]` (`id, timestamp, label, detail, value, recorded`), controlled `activeIndex/onActiveIndexChange`, and optional `onInspectPoint(id)` for deliberate point selection. `onOpenPoint(id)` is available to consumers that want an explicit deep link. Inspector selection persists when the cursor returns to latest. Chart math stays independent of persistence and golf data. |
| `src/app/ui/scorecard.tsx` | `LivingScorecard(round, selectedHole, onSelectHole, metric, onMetricChange, compact?)` takes hole-based round data. Never turn aggregate totals into cells. |
| `src/app/play/signature.tsx` | `SignatureArtwork(round, size?, decorative?, selected?, onSelect?, animate?)`. Scorecard and journal share the same hole-derived contours: 48px for thumbnails and 400px with hole highlighting and PNG export for review. No known measurements or an unfinished tournament round means no artwork. The approved landing keeps its original `src/app/ui/round-signature.tsx` preview. |
| `src/app/ui/icons.tsx` | `Icon(name, size?)` wraps the approved Lucide set; `ContourMark(size?)` is for brand and launch surfaces. |

## Data access and stats

- `src/data/hooks.ts`: `useRounds(source?)`, `usePracticeSessions(source?)`, `useCourses()`, `usePracticeRoutines()`, `useJournalEntries()`, `usePreferences()`. An undefined result means the query is loading. `source` is `personal`, `demo` or `none`; demo reads never fall through to personal storage. Personal round queries merge `rounds` and `aggregateRounds`.
- `src/data/rounds.ts`: use `createRound(input)`, `saveHole(id, zeroBasedIndex, patch)`, `updateRoundDetails(id, patch)`, `finishRound(id, status?)`, `saveRound(round)`, `listRounds()`. Course par and yardage are nullable. On setup, `undefined` leaves saved values alone; `null` clears them. An aggregate record is complete, carries an explicit `aggregate` fact set and has an empty `holes` array.
- `src/data/practice.ts`: `startPractice(routine, focus?)`, `addPracticeAttempt`, `undoPracticeAttempt`, `updatePracticeNotes`, `finishPractice`. The routine snapshot is session-owned and immutable once recorded. Migrated snapshots are labeled `legacy-inferred` or `unavailable`; do not present inferred programs as proven historical protocols. Stream D owns the progression UI and cursor, not the shared snapshot contract.
- `src/data/preferences.ts`: `getPreferences()`, `updatePreferences(patch)` cover recent courses, favorite routine IDs and scalar filter values. `src/data/journal.ts` creates typed lessons, equipment entries, swing thoughts, goals, and notes; legacy links remain valid.
- `src/stats/engine.ts`: `summarizePerformance(rounds)` returns totals, recorded and eligible denominators, plus nullable averages/rates. `getScoreToPar(round)` returns null when no recorded score/par pairing is available. Aggregate rates consume their supplied opportunities; no calculations invent hole facts. Preserve the original distinctions among unknown, zero and false.
- `src/data/backup.ts`: write v2 JSON; read v1 and v2 JSON; validate before atomic replace; never reconcile across the demo/personal DB boundary. Take a JSON backup before schema upgrade if rollback is needed: an older bundle is not a supported reader for a newer schema.

### Pin Intelligence

`useIntelligence()` from `src/intelligence/ai` supplies `{ ai, enabled, paused, settings }`. Call the async methods from deliberate user actions. Each returns `AiResult<T>` with `value`, `source` and `state`; a null value means no available data or tournament pause. A `local` source is the deterministic fallback.

| Method | Input → value |
| --- | --- |
| `ai.roundStory(roundId)` | Personal completed-round ID → evidence-based text. |
| `ai.parseNote(text, options?)` | Up to 2,000 characters → editable `NoteDraft`. The original stays local unless the caller collects per-action consent and passes `{ allowCloudText: true }`. |
| `ai.recap(range)` | `{ from, through, period: "week" \| "season" }` with inclusive local ISO dates → shareable text. |
| `ai.focusRationale(focus)` | A local `GoalEvaluation` → evidence-based text. |
| `ai.practiceRationale(plan)` | A local `PracticeRoutine` → rationale based on drill kinds. |
| `ai.searchToFilters(query, options?)` | Up to 300 characters → `{ kind, text, from, through }`. Dates are inclusive local ISO dates or null. The caller applies and may expose edits to filters; send query text to cloud only with explicit per-action consent. |

`applyNoteDraft({ id, roundId, draft })` is the separate confirmation path. Use a stable caller-generated ID per submitted draft. It checks tournament state, validates all edited fields and writes atomically; it rejects conflicts with already-entered hole stats. Provider keys, response caching and usage are private to the Intelligence IndexedDB database.

## Parallel ownership

| Stream | Exclusive edit paths |
| --- | --- |
| A — Shell, Home, onboarding, settings | `src/app/home/**`, `src/app/shell/workspace.tsx`, plus A-owned colocated styles and tests |
| B — Play | `src/app/play/**`: course, setup, recorder, live spreadsheet editor, scorecard composition, completion |
| C — Game and Journal | `src/app/game/**`, `src/app/journal/**`, `src/stats/**`: weekly/round facts, visualization, source projections and journal |
| D — Practice | `src/app/practice/**`, `src/practice/**`: routines, drill progression, recovery and practice models |
| Lead only | All other paths, including `src/main.tsx`, `src/app/shell/router.ts`, `src/app/ui/**`, `src/app/common.tsx`, `src/styles/**`, `src/data/**`, `src/domain/**`, `index.html`, root/config/public files, shared tests and this contract |

Streams may add feature-local tests and CSS only inside their paths. For a shared API change, send the lead the required input/output and failing case before touching a shared file. Full implementation of round-level spreadsheet mapping belongs to the import workstream via the lead, not the foundation remount.

## Browser checks

`npx playwright install --with-deps webkit chromium`, `npm run build`, `npm run test:e2e`. WebKit on Linux exercises desktop Safari, iPhone, iPad, and a simulated standalone launch; Chromium is secondary. This does not reproduce Apple's installed home-screen chrome, operating-system splash selection, haptics, or force termination.

The root matrix includes the Play and Game colocated specs. Home checks are collected through `tests/foundation.spec.ts`. Use `npm run test:e2e -- src/app/play/play.spec.ts` to run just the Play workflows.
