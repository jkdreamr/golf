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

Use the first worksheet in an XLSX file or the header row of a CSV. Map **Course**, **Date**, **Hole**, and **Score**. Use one row per played hole and the same course, timestamp, tee, and round length for every row of a round. ISO dates without a time are interpreted in the device's local time zone. Leave unknown outcomes blank. Unmapped columns become custom fields. Invalid or repeated hole rows block import until corrected. Keep the **Pin Round ID** column when reimporting a Pin export; it distinguishes rounds with identical course, date, tee, and length. Without an ID, rounds are matched to saved records by course, local calendar date, tee, and length.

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

Use Cloudflare Pages Direct Upload on the free plan. With `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` already set in your shell, run:

```sh
npm ci
npm run build
# Create the project once.
npx wrangler pages project create pin-golf --production-branch main
# Upload this build to production, regardless of the current Git branch.
npx wrangler pages deploy dist --project-name pin-golf --branch main
```

If the name is taken, choose another available name and use it in both commands. No Pages Functions, custom domain, billing, or paid services are needed. Pages serves missing navigation paths from `index.html` by default; keep top-level `404.html` out of `dist` to preserve that SPA fallback. Pin uses hash routes, so no catch-all redirect rule is needed. Vite copies `public/_headers` into `dist`; it keeps the shell, manifest, and service worker revalidatable while fingerprinted files under `/assets/` are immutable. The same `dist` works at the root of any HTTPS static host.
