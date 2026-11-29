# Pin V4 · Courses and Course Atlas

## What ships

| Coverage | V3 | This snapshot |
| --- | ---: | ---: |
| Searchable | 36 Bay Area entries | 12,976 in 56 U.S. state/territory search shards |
| Source-cited scorecards with complete tee yardages | 0 | 1,087 courses, 4,869 tees in 27 scorecard shards |
| Mapped hole geometry | 3 courses, 54 holes | 5 courses, 81 holes |

This is not a comprehensive U.S. directory. Named, active Yardage Hub course and par-3 rows with coordinates are eligible; ranges, disc and miniature golf, multi-layout parent facilities, closed entries and layouts with an explicit count other than 9 or 18 are excluded. The 6,395 entries with no known hole count ask the golfer to choose the layout. Do not confuse absence from the catalog with absence of a real course.

Course ID is the OSM object ID where available and otherwise the Yardage Hub course ID. The ranked join collapses the same ID, or nearby identical normalized names with no conflicting hole count; it does not merge different names or assume that facilities have only one layout. Remaining same-name, same-location matches show the known hole count, source and, if needed, the source ID to distinguish entries without inventing a layout. Existing playable pilot IDs stay stable. The pilot data and offline geometry continue to work. Two V3 driving-range IDs are not listed as playable courses: `way-32828211` (Spartan Golf Complex) and `node-13741758902` (Tri-valley Golf Center). Older rounds keep their own data and can still appear in catalog Recents by saved name.

Search uses course name, city, state/territory abbreviation and region name. Bay Area starts from the small precached index; selecting a different state fetches one searchable shard. United States search loads more shards only after two characters. Scorecards are separate from search and fetched only when entering a course with a published card. If a published scorecard cannot be loaded, the picker says so and keeps manual entry available. The dated regional assets total 3,179,315 bytes uncompressed; the index is 10,461 bytes and the California search shard is 145,946 bytes. No live upstream calls, map tiles, location permission, or GPS.

Search, verified scorecard and mapped geometry are separate. Ratings and slopes are the source's published values by audience, not measurements, estimates, or handicaps. Pin hides the rating and slope pair for nine-hole courses when the source reports a rating above 40 without specifying its hole basis. Every listed tee has complete positive hole yardages, and when a published total is present it must match their sum. Missing par, rating or slope stays unknown. “Verified” denotes source-reviewed, cited data with those checks; Pin did not independently verify every number or audit the freshness of every link.

The picker reads recent rounds by catalog identity rather than looking only at locally saved course IDs. Favorites are browser-local and outside the public pack database. The existing round card editor is the manual correction path and the setup form accepts custom courses. The recorder integration must retain the picker’s yardage array alongside its pars; the separate shared commit applies both to setup so the round freezes the final values. Stream B owns the main setup Recents section and its stored hole snapshot; the picker additionally exposes Recents while searching. No database schema or backup format changed. Favorites are device-local, not part of the JSON backup.

The five maps are Baylands Golf Links, Stanford University Golf Course, Sharp Park Golf Course, Lincoln Park Golf Course and Golden Gate Park Golf Course. The last two are new. Atlas uses actual OSM route, tee, green, bunker, fairway and other available surface shapes. Layer offsets provide visual depth and do not represent elevation. Yardages in the Atlas are approximate static computations from mapped tee/green/hazard geometry: no live positions, survey accuracy, inferred tee lengths, or pin locations. Private notes, printable hole sheets and explicit offline packs remain available. History analytics and the pre-round brief are unavailable in tournament mode.

## Sources and license decisions

| Source | Download/evaluation | Decision |
| --- | --- | --- |
| [Yardage Hub](https://github.com/lukhed/yardage-hub-data/tree/75bfe52464686d7b735ee39d650d436b0499ad9a) | Pinned 2026-11-28 Git export; 16,646 CSV entries across all exported kinds/statuses, 5,416 tees, 94,394 tee-hole values. Checked decoded names, playable status, OSM IDs, explicit counts, cited scorecards, pars, yardages and ratings. | **ODbL 1.0**. Redistribute the adapted database under ODbL with Yardage Hub and OSM credited. Missing names and ambiguous or non-playable rows are not promoted. |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via Overpass | Two small geometry downloads, sent one at a time using a descriptive user agent; validated exactly 18 and 9 unambiguous numbered routes, respectively. Mail.ru mirror succeeded for Lincoln Park and Golden Gate Park. A Presidio request returned 504 and a bounded fallback timed out, so Presidio remains unmapped in Pin. | **ODbL 1.0**, © OpenStreetMap contributors. Preserve timestamp and map links; same license for the public adapted files. |
| [OpenGC export](https://api.opengc.net/api/public/export/odbl-courses.json.gz) | Downloaded 5,347,518 compressed bytes, timestamp 2026-11-20T19:55:39.443Z, 31,102 rows including 15,656 U.S. rows. One U.S. record was marked community-verified; its Pineway layout repeats multiple hole yardages. Stanford's unverified export values are not evidence for rating/slope. | **ODbL 1.0**, per-record attribution required, with additional source credits where applicable. No rows imported; prefer direct Yardage Hub source cards to overlapping or uncertain values. No website scrape. |
| [OpenGolfAPI](https://opengolfapi.org/attribution) | Downloaded [the public Sugar Loaf course response](https://api.opengolfapi.org/v1/courses/7de8c95e-c3b2-4b00-8a68-420f9a6a6b90); includes location and pars with OSM attribution but no tee yardages or ratings in that response. | **ODbL 1.0** for core golf data; other layers carry their own licenses. Evaluated only; no runtime dependency or duplicate merge. |
| [GolfCore](https://www.golfcore.org/developers/docs/) | Reviewed the public developer terms/docs; API requires an account/key, and the documented data-use terms prohibit redistribution. | Not an open redistributable dataset for this use. No account, API key or course data downloaded. |

Public downloadable data and attribution: [/course-data/README.txt](/course-data/README.txt). Underlying sources receive attribution in search and Atlas, and verified cards link to their published source. No private golf records are included.

## Reproduction and testing

- Rebuild the static region/catalog assets with `python docs/v3/build-us-catalog.py /path/to/yardage-hub-data` against the pinned snapshot above.
- Rebuild additional packs with `node docs/v3/build-extra-course-packs.mjs relation-2142043 18 lincoln.json way-30903221 9 golden-gate.json`. The course IDs are [Lincoln Park](https://www.openstreetmap.org/relation/2142043) and [Golden Gate Park](https://www.openstreetmap.org/way/30903221); both pack timestamps are 2026-11-29T03:49:24Z. Inputs are Overpass JSON with geometry: Lincoln Park golf ways within `(37.775,-122.515,37.810,-122.478)`; Golden Gate Park golf and natural wood/water ways within the area for way 30903221, including the boundary. Request only the relevant golf tags (`hole|fairway|green|bunker|tee|water_hazard|lateral_water_hazard`). The projector is the one used by the existing pilot.
- `src/data/course-coverage.test.ts` is the named coverage panel: 53 real courses across 22 states/districts, spanning municipal and recreational courses, nine-hole layouts, and prominent venues. All panel queries find the expected state/region match; Kapalua and Pineway are explicit search misses. Tests also verify distinct North/South Torrey Pines records, one Stanford result, regional lazy loading, and separate Golden Gate Park scorecard/map/count flags. This is a search and snapshot integrity sample, not a visit or verification against 53 independently maintained scorecards.
- WebKit workflow evidence covers a California look-up, published Baylands Black tee data, repeat selection, nine-hole-only Golden Gate Park confirmation, favorites, and saving/reopening the mapped pack offline. Timing is automated browser time, not golfer think time or a field benchmark.

| WebKit viewport and appearance | Lookup to recorder | California shard to results | Filter to result | Recent row to setup | Offline Atlas reload |
| --- | ---: | ---: | ---: | ---: | ---: |
| 390 × 844 light | 7,388 ms | 182 ms | 132 ms | 798 ms | 419 ms |
| 390 × 844 dark | 6,800 ms | 145 ms | 79 ms | 684 ms | 558 ms |
| 1440 × 950 light | 8,581 ms | 117 ms | 61 ms | 404 ms | 347 ms |
| 1440 × 950 dark | 7,509 ms | 139 ms | 83 ms | 611 ms | 676 ms |

Each row is one run against a local production build, in a fresh browser context, with other verification running on the host. Lookup starts from Play and counts nine actions: start setup, open course search, set region, type the query, select the course, select layout, select tee, use the scorecard, then start the round. Typing counts as one action; screenshot capture time is excluded. The recent-row timing measures the single selection once the catalog picker is open; starting the round from restored setup is a separate action.

Review recheck: starting from the open setup sheet with the default Bay Area region, Baylands Black took five taps and one search to return to setup, or six taps and one search to open the recorder. One automated run per appearance measured 2,358–2,910 ms to setup and 2,932–3,555 ms to recorder, excluding screenshots and optional course-card inspection. The recorder check read back all 18 published hole yardages from IndexedDB.
