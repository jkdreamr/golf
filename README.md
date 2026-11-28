# Pin — Know your game.

Pin is a private golf journal. Record rounds and practice, then explore the stats you actually entered. Personal records and analytics stay in this browser; there is no account, server, or cross-device sync.

## Run locally

Requires Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Use `npm run build && npm run preview` to try the production PWA on localhost. Open it online once before testing offline mode. The browser's Install or Add to Home Screen action is available on supported devices.

## Use Pin

- **Game:** Record a live round one hole at a time, or choose the past-round spreadsheet and set the date played. Finish after any played hole. Empty cells mean unknown; entering zero or No records a result. Review completed rounds and select stats on the scorecard.
- **Practice:** Start or customize a routine and record attempts. Undo works on the most recent attempt. Sessions left unfinished remain available to resume.
- **Journal:** Search rounds, practice sessions, and notes. Add equipment changes and swing thoughts as journal entries.
- **Data:** Create or edit stat templates, work with round spreadsheets, print a custom stat sheet, and export a full JSON backup. Keep backups outside the browser. Private browsing, clearing site data, and storage eviction may remove local records. Backup restore replaces local data only after confirmation.
- **Demo:** The public sample scorecard and trend data are read-only against personal storage.

### Importing spreadsheets

Use the first worksheet in an XLSX file or the header row of a CSV. Map **Course**, **Date**, **Hole**, and **Score**. Use one row per played hole and the same course, timestamp, tee, and round length for every row of a round. Use ISO dates or timestamps to avoid ambiguous month/day ordering. Leave unknown outcomes blank. Unmapped columns become custom fields. Invalid or repeated hole rows block import until corrected. Existing rounds with the same normalized course, exact timestamp, normalized tee, and round length are skipped rather than overwritten.

CSV and XLSX are round-hole exports; use JSON for full fidelity, including practice, templates, notes, and settings.

## Checks

```sh
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

See [DESIGN.md](./DESIGN.md), [STATISTICS.md](./STATISTICS.md), and [QA.md](./QA.md).

## Free static deployment

Use an authorized free Cloudflare Pages project. Connect this Git repository, select the approved production branch, and set the build command to `npm run build`, the output directory to `dist`, and `NODE_VERSION` to `22`. Do not add Pages Functions, paid services, or billing. The same `dist` directory works on any HTTPS static host at its root. Routes use hashes, so a server-side rewrite is unnecessary. The checked-in `public/_headers` policy keeps service-worker update checks fresh on Pages.
