# Pin V3 Feasibility Study

**Decision: build better round prep and protect fast scoring.** Start with a small set of reviewed courses. Make the catalog and map optional. Keep scoring, practice and history local with no account. Defer live GPS and cloud sync until their release gates are met.

**Evidence key:** **Verified** means measured in a stream or checked against a cited source. **Proposed** means not built in Pin. **Estimate** means inferred and not a guarantee. This independent study uses V2 base `e42409b7560efa50685ebe900a5c574e52e71d10`. Nothing was deployed.

## Key Findings

| Finding | Decision |
| --- | --- |
| **Verified:** At 390 and 1440 CSS pixels, WebKit recorded Essential score and putts in three presses, started a recent saved round from Home in two and finished from the last hole in one. Setup couples a quick start with editing the course and configuring the round. | **Proposed:** Lead with Resume and Start Round. Move course editing and advanced options out of the fast path. Try Play, Practice and History as the three destinations. |
| **Verified:** OSM was the only tested source with hole geometry that fit the free redistribution path. It had hole lines for 45 of 46 courses. Forty outlines had at least 18 lines, but 14 outlines contained multiple layouts. | **Proposed:** Launch reviewed layouts, not worldwide coverage. Match facility → layout → hole explicitly. If uncertain, ask the golfer or omit the map. |
| **Verified:** Open sources supplied full par for 40 of 46 courses. OpenGC had tee yardage for only 12; yardage-hub had it for four US courses. Two US cards were checked against official sources. | **Proposed:** Treat a scorecard and a map as different things. Leave unknowns blank and allow local edits. Never turn a mapped distance into an official tee yardage. |
| **Verified:** The lab built a 35-record Bay Area catalog and an 18-hole Stanford SVG yardage book. They need no map tiles or location permission. | **Proposed:** Save a reviewed course pack before a round. Offer diagrams and print as prep. Do not require a course pack to play. |
| **Verified:** The prototypes never open the player database. The catalog recovered previously loaded data when requests failed. It did not prove a cold offline PWA launch. | **Proposed:** Separate public course data from private records. Test offline start after saving a pack. Keep manual backup and restore as the $0 recovery path. |

### What To Ship First

1. **Simpler Play.** Keep Essential scoring at three presses. Let golfers skip optional stats and never infer them. Retain a no-map quick start.
2. **A reviewed offline pilot.** Publish a versioned course pack with provenance. Let golfers see the pack size and save status. Freeze the scorecard used for each round so a map update cannot change history.
3. **A prep-only yardage book.** Show where the data came from and what is missing. Defer live ranging, always-on location and automatic sync. Keep competition protections independent of prep.

**Verified baseline, not a V3 outcome.** The V2 stream completed the six workflows and 12 supplemental checks at both widths. The separate built-PWA suite reported 86 passes and four skips; its standalone simulation also passed. Scripted timing excludes reading, discovery and physical use. [V2 critique and traces](../../research/v3/V2-CRITIQUE.md)

## Coverage Results

**Verified sample:** 46 courses in nine regions. [Coverage CSV](../../research/v3/coverage.csv) contains 260 course-source observations. [Regional results](../../research/v3/coverage.md) and [source methodology](../../research/v3/DATA.md) give the breakdown. Columns count courses with a field present. For OSM, the parenthesized counts mean at least 18 entries in the outline. They do not prove one complete layout. “Paid” and “closed” are not eligible coverage.

| Source | Matched / Tested | Par Present | Tee Yardage Present | Hole Lines | Green Shapes | Use |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| OpenStreetMap | 46 / 46 | 41 (37 ≥18) | 1 | 45 (40 ≥18) | 46 (38 ≥18) | Core geometry |
| OpenGC export | 40 / 46 | 20 | 12 | 0 | 0 | Reviewed enrichment |
| yardage-hub | 15 / 15 US | 12 (11 full) | 4 | 0 | 0 | Reviewed US enrichment |
| OpenGolfAPI | 15 / 15 US | 12 partial | 1 total only | 0 | 0 | Hold for provenance review |
| GolfCore | 44 / 46 | 44 flagged | 44 flagged | 41 paid | 41 paid | Closed. Exclude |
| TeeTime.AI | 46 / 46 | 0 | 0 | 0 | 0 | Directory only |
| Wikidata | 29 / 46 | 15 total only | 0 | 0 | 0 | Directory only |

- **Verified:** 990 of 1,016 OSM hole lines had a green within 15 m; 977 yielded both front and back intersections. Median depth along the line of play was 27.6 m. The data stream used intersections; the interactive prototype uses nearest and farthest green vertices from a mapped tee and the polygon centroid. Neither method is field-validated. OpenGC hole points were about 180 m from the OSM green centre at the median. Do not use them as green or pin coordinates.
- **Verified:** Rancho Park and Torrey Pines South each matched 18/18 official pars for OSM, OpenGC and yardage-hub. The open yardage sources matched all 18 back-tee values on both cards within 5 yd; Rancho Park OpenGC is the tolerance case. These are spot checks, not global validation. [Scorecard comparison](../../research/v3/data/spotcheck.csv) · [Rancho Park card](https://golf.lacity.gov/wp-content/uploads/sites/9120/2023/08/scorecard_insidechart_9x6_rancho-FINAL1.pdf) · [Torrey Pines South card](https://www.torreypines.com/wp-content/uploads/2020/11/TPS_11-24-20.pdf)
- **Verified:** The sample favors well-known courses and larger municipals. There was no tested government hole dataset. No non-US official scorecard accuracy was checked. One official PDF was blocked; there was no attempt to bypass it. **Estimate:** Coverage for an ordinary course can be lower. Use a stratified random sample before expanding.

## Proposed Architecture

| Layer | Design |
| --- | --- |
| Build | Use regional [Geofabrik extracts](https://download.geofabrik.de/) for scale. Use [Overpass](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html) only for bounded research queries. Join layouts using explicit tags or reviewed assignments. Enrich with the [OpenGC ODbL export](https://www.opengc.net/license) and [yardage-hub snapshot](https://github.com/lukhed/yardage-hub-data) only when field provenance and matching pass. |
| Publish | Put versioned region indexes and geometry packs on static Pages. Keep source IDs, attribution, dates, checksums and a last-good manifest. Use grouped files to stay inside the free asset caps. Search locally within the selected region. No per-keystroke lookup or public basemap tiles. |
| Open Course Store | Keep public packs in a dedicated Dexie database. Save explicitly with progress and a recoverable quota error. Cache the app shell with its service worker. Request storage persistence as a best effort. Pin a release for active rounds and prune unpinned packs. |
| Player Store | Keep V2 records and backup contracts. Reference a public layout version and freeze the minimum card selection needed for history. Preserve unknown versus zero, partial and aggregate rounds, practice snapshots and recorded denominators. Keep personal edits and player exports private. |
| Yardage | Render SVG from vectors. Hide ambiguous targets and mark map estimates. Do not imply current pin, slope, official yards or hazard clearance. Default to prep and print. Candidate GPS is foreground only and never a condition for scoring. |
| Recovery | Preserve validated local JSON backup and restore. Later, pilot opt-in user-owned encrypted snapshots in Google Drive. Before multi-device edits, prove an idempotent operation log, explicit same-field conflict resolution, delete tombstones and key recovery. Never let sync block local play. |

**Verified licence and ToS basis.** Show “© OpenStreetMap contributors” on screen and print. Provide [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) terms and a machine-readable derived database or qualifying reproduction route. Keep per-record attribution for enriched fields. See [OSM copyright](https://www.openstreetmap.org/copyright), [OSMF attribution](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines), [tile policy](https://operations.osmfoundation.org/policies/tiles/) and [Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/). Do not scrape OpenGC ([terms](https://www.opengc.net/terms)) or redistribute [GolfCore](https://www.golfcore.org/terms/) or [GolfCourseAPI](https://golfcourseapi.com/terms) records. The study only kept GolfCore coverage flags. [OpenGolfAPI](https://opengolfapi.org/) documented 1,000 daily requests but returned a 500 limit header. Some field provenance also needs review. Do not depend on the live API.

**Proposed legal release gate:** Confirm share-alike handling and the boundary around frozen scorecard fields in private records before shipping. Separating stores is a design control, not a legal conclusion.

**Verified GPS spec:** The [W3C accuracy definition](https://www.w3.org/TR/geolocation/#dom-geolocationcoordinates-accuracy) specifies a horizontal 68% radius in metres. Secure context and permission apply. The spec gates acquisition on visibility; native iOS and Android behavior was not measured. **Estimate:** The data stream inferred 3–10 m in open sky and 10–30 m or worse under obstructions, not a device claim. **Proposed:** Field-test 10 m and 25 m gates for displaying a rounded estimate, warning or hiding it. Show the reported uncertainty wherever a number is shown; it does not include map error. Do not retain location traces or imply background GPS.

[Architecture and provider comparison](ARCHITECTURE.md) · [Product sketches](PRODUCT-SKETCHES.md) · [V2 contracts](../CONTRACTS.md) · [Statistics](../../STATISTICS.md) · [Ask Pin limits](../v2/ASK-PIN.md)

## Prototypes

| Prototype | Verified Scope | Evidence |
| --- | --- | --- |
| Course Catalog | 35 Bay Area OSM records. Local fuzzy matching and a dedicated IndexedDB cache. The manifest plus index shards total 1,372 B gzip per-file summed. These are mapped objects, not verified public-access courses. | [Catalog Screenshot](../../research/v3/screenshots/catalog-webkit-1440-light.png) |
| Stanford Yardage Book | 18 selectable holes. Green estimates and approximate hazard carries from OSM. Zoom and pan. Light and dark modes. Geometry is 39,093 B gzip. | [Yardage Book Screenshot](../../research/v3/screenshots/hole-webkit-1440-light.png) · [Standalone Report](../../research/v3/REPORT.html) |
| Print | Single-hole print view. A4 PDF generated in Chromium. The original prototype uses decorative contour lines, not elevation; the embedded report omits them. | [Print Screenshot](../../research/v3/screenshots/print-webkit-390-light.png) · [Hole 7 PDF](../../research/v3/screenshots/yardage-book-hole-7.pdf) |
| V2 Baseline | The current Essential layout has a quick score path but displays optional choices alongside it. | [Essential Scoring Screenshot](../../research/v3/v2-critique/390-02-essential-hole-before.png) |

The prototype stream captured 12 WebKit screenshots and 12 recordings across 390/1440 and light/dark. [Lab run instructions](../../research/v3/README.md)

## Priorities And Effort

**Proposed.** Effort in engineer-weeks is an **estimate** for design, implementation and QA in an existing codebase; it excludes waiting for legal, OAuth review or device access.

| Priority | Work | Effort | Gate |
| --- | --- | ---: | --- |
| P0 | Simplify Play setup and resume. Keep optional stats one level deeper. Preserve manual entry and existing links. | 1–2 | Two presses for a recent round and three for Essential score and putts. No loss of stored or unentered fields. |
| P0 | Reviewed OSM packs and local catalog. Establish provenance, offline save and frozen cards. | 2–4 | Sample ordinary courses, verify layout and green matches, review licences and rehearse offline device restart. |
| P1 | Prep yardage book and print. Add explicit uncertainty and stale-pack states. | 1–2 | Suppress questionable matches and test physical mobile viewing and storage failure. |
| P1 | Practice and History consolidation. Add aggregate import preview and compare compatible rounds. | 2–4 | One canonical record view. Totals stay totals. Preserve denominators and links. |
| P2 | Test foreground GPS. Prototype Course DNA and range rehearsals with the deterministic Practice Compiler. Keep the existing Round Signature on review. | 2–4 | Device and course trials. No fabricated carries, shots or course ratings. No paid inference. |
| P2 | Optional encrypted Drive recovery pilot. Multi-device sync only after recovery succeeds. | 2–3 recovery; 3–6 more for sync | Unbilled project. Test revocation, account switching, conflicts, quota and lost credentials. |

## Limitations And Release Gates

- **Verified gaps:** Hole 1's shown green may belong to an adjacent hole; the location of its flag does not prove the match. Synthetic WebKit pinch is not a physical iPhone test. The report's offline file check does not establish installed PWA cold launch, storage persistence, device GPS accuracy or Google sync. No online provider integration was built.
- **Verified data scope:** Raw OSM research JSON is approximately 23 MB. It stays in research and is not a deploy asset. A public pilot needs ordinary-course sampling, scorecard spot checks outside the US and a repeatable course assignment review.
- **Proposed product boundaries:** No map requirement, passive tracking, cloud AI requirement, unsupported handicap claim or background promises. Honor V2 competition privacy. Keep private rounds and public map data out of each other's exports. If retaining Ask Pin, use only the optional local or explicit copy-and-open path in the default $0 design.

## Cost And Quota

**Estimated scenarios:** 100 / 10,000 / 100,000 monthly users treated as daily sync users. Two reads and two writes per user per day imply 400 / 40,000 / 400,000 requests per day. At 200 KB retained each that is 0.02 / 2 / 20 GB. This is a planning model, not measured traffic or a price quote.

| Path | 100 | 10,000 | 100,000 | When A Cost Would Appear |
| --- | ---: | ---: | ---: | --- |
| Static Pages + local Dexie + manual export | $0 | $0 | $0 | Static requests are free. The free plan caps builds and assets. Shrink or split before considering a paid plan. |
| Drive Standard REST + user-owned app data | $0* | $0* | $0* | Remain on unbilled Standard and respect quota. Scaled usage or user storage upgrades are outside scope. Pilot only. |
| Workers + D1 / SQLite Durable Objects | $0* | $0* | Outside free limits | Free request and storage ceilings are crossed in the high scenario. Paid Workers starts at $5/mo before applicable overages. Not the recommended path. |
| R2 / commercial sync or golf APIs | Excluded | Excluded | Excluded | R2 requires subscription checkout even within allowance. Commercial offerings can require fees or prohibit redistribution. |

*Conditional, not provisioned or tested. No billing enrollment, paid fallback or card-dependent key is allowed. If free limits are hit, keep the local path rather than automatically switching tiers.*

**Verified documentation:** [Pages static pricing](https://developers.cloudflare.com/pages/functions/pricing/) and [limits](https://developers.cloudflare.com/pages/platform/limits/) (20,000 files and 25 MiB per asset on Free). [Drive appDataFolder](https://developers.google.com/workspace/drive/api/guides/appdata), [browser OAuth token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model) and [Drive quotas](https://developers.google.com/workspace/drive/api/guides/quotas). [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/), [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) and [R2 setup](https://developers.cloudflare.com/r2/get-started/). See the [architecture cost model](ARCHITECTURE.md#cost-and-quotas) for exclusions, per-service assumptions and illustrative paid estimates.
