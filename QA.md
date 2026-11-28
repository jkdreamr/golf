# QA

Automated checks exercise weighted statistics, unknown/false/zero values, Dexie migration and persistence, spreadsheet validation and deduplication, and atomic backup restoration.

| Check | Result |
| --- | --- |
| `npm test` | 12 tests passed across 4 files |
| `npm run typecheck` | No TypeScript diagnostics |
| `npm run build` | Production build generated the manifest and service worker with 17 precache entries |
| `npm run test:e2e -- --workers=4` | 32 passed (eight workflows across four width/theme combinations) |
| `npm audit --omit=dev` | 0 vulnerabilities with jsPDF 4.2.1 and SheetJS 0.20.3 from the [official distribution](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/) |
| Chromium visual review | Landing, round summary, demo, Game, Journal, Practice, a drill, Data, live recorder, and spreadsheet inspected in light and dark at 1440 × 950 and 390 × 844. The review caught a clipped duplicate total in the compact scorecard; front, back, and overall totals remain above its table. |

The Playwright matrix uses Chromium at both widths in both themes. It covers partial-round spreadsheet entry, a full nine-hole live round with undo and autosave/reload, publication to Game and Journal, all six practice drills with attempt and undo, historical template snapshots, and offline reload served by the production service worker. Import/export coverage uploads an actual XLSX workbook, maps a column, checks duplicates, reads the exported XLSX and CSV, verifies zero and false survive, and checks the printable PDF download. It also checks scorecard and chart interactions, and runs axe's WCAG 2.0/2.1 A/AA checks, page overflow, and visible text sizing on the six main routes. Automated accessibility checks do not establish full WCAG conformance.

The 40 screenshots are saved under `/home/ubuntu/pin-qa/` on the QA machine, with prefixes `desktop-light`, `desktop-dark`, `mobile-light`, and `mobile-dark`.

Round DNA was deferred: the app reports measured outcomes and sample sizes rather than assigning an archetype from sparse data. Paper scanning is not included.

## Physical-device checks still to do

- Install from Safari on iOS and Chrome on Android; relaunch in airplane mode and resume a saved round.
- Verify an update waits for consent, including when a round is open, then reload and confirm local records are intact.
- Check bottom-tab safe areas, soft-keyboard overlap, chart touch scrubbing, and one-handed recording speed outdoors.
- Test VoiceOver and TalkBack in setup, live recording, chart controls, and the Journal.
- Print the PDF and check legibility; test backup export/recovery after clearing storage on a device.
