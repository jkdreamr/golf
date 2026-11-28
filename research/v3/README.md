# Pin V3 Prototype Lab

Independent research from Pin V2 integration commit `e42409b7560efa50685ebe900a5c574e52e71d10`. Nothing in the Pin application is replaced or deployed.

- **Course Catalog:** 35 named Bay Area OSM records. Try `hardng park` or `stanfrd`. Select a result to read details. Previously loaded course data can be retrieved from the open-course cache when the data requests fail.
- **Yardage Book:** Stanford University Golf Course. Switch among all 18 holes. Use the zoom buttons, pinch with two fingers, or hold Ctrl while scrolling. Drag a zoomed map to pan.
- **Print:** Select **Print View** for a single hole. Use **Print / Save PDF** in a browser. [Sample A4 PDF for Hole 7](screenshots/yardage-book-hole-7.pdf).
- [Architecture and licence notes](../../docs/v3/ARCHITECTURE.md) · [Product sketches](../../docs/v3/PRODUCT-SKETCHES.md)

## Run Locally

From `research/v3/prototypes/` with Node 20.19+ or 22.12+:

```sh
npm ci
npm run catalog -- --port 5173 --strictPort
# In a second terminal:
npm run hole -- --port 5174 --strictPort
```

The catalog runs at `http://localhost:5173/` and the book at `http://localhost:5174/`. No API calls besides local static data requests are made. No account or secret is needed. Set `VITE_BOOK_URL` if the book is on a different development URL. `npm run build` creates separate `catalog/dist` and `hole/dist` bundles; the built catalog expects its sibling at `../hole/` unless overridden. Build outputs and installed dependencies are not checked in.

`npm test` checks shards, typo search, all 18 mapped routes and distances, and the missing-green behavior. With both development servers running, `node capture.mjs` exercises and captures WebKit and exports an A4 PDF via Chromium. Install the configured Playwright browsers and their OS dependencies if they are absent. WebKit emulates a touch viewport; two-pointer logic is verified with synthetic events. The prototype hasn't been tested with physical iPhone pinch input.

## Evidence

Each cell links to the screenshot and recording taken in WebKit. Width is in CSS pixels. Print screenshots show the themed print preview; the physical print stylesheet removes controls and forces the legible light palette.

| Surface | 390 Light | 390 Dark | 1440 Light | 1440 Dark |
|---|---|---|---|---|
| Catalog | [PNG](screenshots/catalog-webkit-390-light.png) · [WebM](screenshots/catalog-webkit-390-light.webm) | [PNG](screenshots/catalog-webkit-390-dark.png) · [WebM](screenshots/catalog-webkit-390-dark.webm) | [PNG](screenshots/catalog-webkit-1440-light.png) · [WebM](screenshots/catalog-webkit-1440-light.webm) | [PNG](screenshots/catalog-webkit-1440-dark.png) · [WebM](screenshots/catalog-webkit-1440-dark.webm) |
| Yardage Book | [PNG](screenshots/hole-webkit-390-light.png) · [WebM](screenshots/hole-webkit-390-light.webm) | [PNG](screenshots/hole-webkit-390-dark.png) · [WebM](screenshots/hole-webkit-390-dark.webm) | [PNG](screenshots/hole-webkit-1440-light.png) · [WebM](screenshots/hole-webkit-1440-light.webm) | [PNG](screenshots/hole-webkit-1440-dark.png) · [WebM](screenshots/hole-webkit-1440-dark.webm) |
| Print Preview | [PNG](screenshots/print-webkit-390-light.png) · [WebM](screenshots/print-webkit-390-light.webm) | [PNG](screenshots/print-webkit-390-dark.png) · [WebM](screenshots/print-webkit-390-dark.webm) | [PNG](screenshots/print-webkit-1440-light.png) · [WebM](screenshots/print-webkit-1440-light.webm) | [PNG](screenshots/print-webkit-1440-dark.png) · [WebM](screenshots/print-webkit-1440-dark.webm) |

## Data And Reproduction

The checked-in data is sufficient to build and run both prototypes. For an intentional refresh only, run `node catalog/build-catalog.mjs` and `node hole/build-geometry.mjs` serially. The scripts each make small, documented Overpass queries and allow a single alternative endpoint via `OVERPASS_URL`. Wait rather than retrying a busy public endpoint or integrating it as a live dependency. Optional positional arguments accept prior JSON responses: catalog search and Stanford relation responses for the catalog, and way and relation geometry responses for the book. The checked-in release used Overpass responses dated 2026-11-28 UTC. A later refresh may differ.

**© OpenStreetMap contributors.** All files under the prototypes' respective `public/data/` directories are derived from [OpenStreetMap](https://www.openstreetmap.org/copyright) and available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). These compact files are the corresponding adapted database. The screenshots, recordings, and PDF retain attribution in the rendered surface. No proprietary maps, public map tiles, private player data, or elevation measurements were used.
