# Pin Design & Architecture

## Product contract

Pin is a local-first golf performance journal for golfers who want to record a round without breaking their rhythm, practice with a plan, and review what they actually entered. It has three primary destinations—Game, Journal, Practice—and one always-available Record action. It does not require an account, upload personal data, or promise cross-device sync.

The interface favors exact, useful information over decoration. Empty states explain what can be recorded next; charts do not render until there is real data; sample records only appear in a clearly marked demo that never writes to the user's database. No testimonials, course facts, measurements, official handicaps, strokes gained, or causal coaching claims are fabricated.

## Design system

- **Light palette:** canvas `#F8F8F5`, ink `#121316`, accent `#2948F5`.
- **Dark palette:** canvas `#121316`, ink `#F8F8F5`, accent `#889BFF`.
- **Typography:** locally bundled Geist for interface text, with tabular numerals for values.

Round DNA is not included: Pin shows recorded patterns with their sample sizes and denominators rather than assigning an archetype from sparse or incomplete rounds. Paper scanning is out of scope; use the printable sheet alongside manual or spreadsheet entry.
- **Surfaces:** open canvas for the trend and recorder; softly elevated, 22px inset groups for secondary reading and navigation. Blur belongs to the mobile tab bar, not card backgrounds.
- **Desktop:** a quiet sidebar with wide tables and charts in a constrained analysis workspace.
- **Mobile:** one translucent bottom tab bar keeps Record in reach and respects the safe area. Scorecards and spreadsheets scroll in their own regions.
- **Motion:** frequent entry is immediate, with short press and hole-transition feedback. The trend cursor tracks the pointer directly and settles toward the latest round on release. Every motion respects reduced-motion preferences.
- **Accessibility:** semantic controls, visible keyboard focus, explicit labels, live save/status messages, non-color-only score marks, and tap/click alternatives for all gestures.

## Interaction rules

1. Start a 9- or 18-hole round, resume the last active round, or enter a past round after play.
2. Each hole is autosaved locally as it changes. Unplayed holes remain empty; partial rounds do not acquire fictional scores or statistics.
3. Unknown is stored as `null`; `false`, `0`, and empty-but-intentional text remain separate values. A missing stat is never interpreted as a miss or a zero.
4. Tournament mode suppresses analytical cues during recording; it does not assert that Pin is approved under any particular event's rules.
5. The demo uses an in-memory dataset, is labeled as a demo, and never imports or mutates real IndexedDB records.
6. Import and restore previews are non-destructive until the golfer confirms them; backup restore is atomic and versioned.

## Architecture

The app is a static React + TypeScript + Vite PWA. Dexie wraps IndexedDB; all domain calculations run in the browser. No API server, remote database, analytics service, paid asset, or paid API is used. A prompt-based service-worker update avoids replacing the running app without consent; Workbox precaches the static shell for offline use.

### Local data

- `rounds`: hole-by-hole records with a course/tee/par snapshot, classification, template, notes, status, and timestamps.
- `courses`: manually entered course names, locations, tees, pars, and yardages for reuse.
- `templates`: reusable stat-field definitions. Round values stay in the round's own snapshot, so editing a template cannot rewrite history.
- `routines` and `practiceSessions`: reusable drill definitions and individual, undoable attempts.
- `journalEntries`: searchable round, practice, equipment, lesson, and free-note history.
- `settings`: local performance goals. The browser's theme preference is stored separately from golf records.

Dexie schema versions keep migrations explicit. JSON backup versioning is independent of IndexedDB's schema version; restore validates the payload before an atomic replacement. The UI explains that clearing browser/site data can remove records and that exports are the user's portable backup.

V3 uses Dexie `version(4)` (native IndexedDB version 40). V4 reserves integer Dexie versions 41–45 (native 410–450), not Dexie 4.1–4.5. Integrate migrations 41–44 before deploying version 45: a database already at 45 will not run an earlier version's upgrade callback. Keep all upgrade steps idempotent.

## Statistical contract

The statistics engine aggregates numerators and observed denominators across holes; it never averages round percentages. It keeps three counts for rates: successes, outcomes recorded, and opportunities eligible. The displayed rate is only `successes / recorded`; completeness can be shown separately as `recorded / eligible`. This lets a golfer see missing data without silently counting it as a miss. Definitions, sources, and edge cases are in [STATISTICS.md](./STATISTICS.md).

The initial metrics are scoring, fairways, greens in regulation, scrambling, putts, and penalties. FIR excludes par 3s. GIR is recorded explicitly and means the putting green, not the fringe. Scrambling success is par or better after a known GIR miss. There is no unsupported strokes-gained estimate, putting-distance stat, or official-handicap calculation.

## Research applied

- **Taste Skill**: show the actual product UI, keep one clear purpose per section, and avoid generic image/card filler.
- **Emil Design Engineering + Animate**: make frequent actions immediate, spend motion only on feedback or meaningful state transitions, use transform/opacity, and respect reduced motion.
- **Uizze anti-ui-slop / UI Taste**: start with a concrete product/task, define a small coherent design contract, cover important/empty states, and inspect a real rendered result rather than treating a build as design verification. The free skills and public guides were used; paid Uizze MCP access was neither requested nor used.
- **Vercel Web Design Guidelines**: semantic elements, labels, visible focus, reduced-motion behavior, tabular numerals, explicit button behavior, empty states, responsive touch targets, safe areas, and no gesture-only controls.
- **Interface patterns studied**: Robinhood's direct chart scrubbing; Apple Health/Fitness's focused trends and user-chosen metrics; Hevy/Divot's reusable routines and one-tap practice logging; BirdieNote's large hole-by-hole input; Accel Golf's traditional-stat breakdown and drills; TheGrint's course-aware round stats. Pin borrows these interaction patterns, not brand visuals, cloud services, or paid features.

## Official source locations

- [Taste Skill](https://github.com/Leonxlnx/taste-skill/tree/main/skills/taste-skill)
- [Emil Design Engineering](https://github.com/emilkowalski/skills/tree/main/skills/emil-design-eng) and [Animate](https://github.com/emilkowalski/skills/tree/main/skills/animate)
- [Uizze anti-ui-slop](https://github.com/uizze/uizze/tree/main/skills/anti-ui-slop) and [UI Taste](https://uizze.sh/.well-known/agent-skills/ui-taste/SKILL.md)
- [Vercel web-design-guidelines](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines), including its bundled [`references/command.md`](https://github.com/vercel-labs/agent-skills/blob/main/skills/web-design-guidelines/references/command.md)
