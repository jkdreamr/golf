# Pin V3 — course data and foreground GPS feasibility

Branch `devin/pin-v3-data`. Research only. Nothing here ships in `src/`.
Checked on 2026-11-28 unless noted.

Legend: **[V]** verified by reading the official page, licence, file or API response on the date above. **[I]** inferred or estimated. Treat [I] as a hypothesis to test.

## 1. Answer first

| Question | Answer |
|---|---|
| Is there a free, lawful, cacheable course source? | Yes. OpenStreetMap plus ODbL derivatives (OpenGC export, yardage-hub, OpenGolfAPI). [V] |
| Can Pin ship it offline? | Yes, if Pin bundles or fetches ODbL files and shows attribution. ODbL allows caching and redistribution with share-alike on the database. [V] |
| Worldwide hole geometry? | Only where OSM volunteers mapped it. Strong for famous courses. Thin for ordinary courses. See `coverage.md`. [V for the sample] |
| Per-tee yardages? | Rare in open data. Usable for the US sample (yardage-hub, OpenGC). Rare elsewhere. [V for the sample] |
| Green front/centre/back? | Derivable from OSM green polygons and hole lines when both exist. Not an official measurement. [V method, I accuracy] |
| GPS distance accuracy? | Phone browser fixes are often a few metres to tens of metres. Pin must show the reported accuracy and hide numbers when it is poor. [V spec, I typical values] |

Recommended pipeline (detail in section 6):
1. Build an ODbL "course pack" offline from a Geofabrik extract or a small Overpass query per course. One file per course.
2. Enrich par and yardage from OpenGC/yardage-hub ODbL dumps where they agree with OSM.
3. Store packs in a separate Dexie database or store from player rounds. Never write player data into a pack.
4. Show "© OpenStreetMap contributors" plus each pack's source line on the course screen.

## 2. Sources

### 2.1 Summary table

| Source | Licence | Auth | Limits | Cache / offline | Redistribute | Fit for Pin |
|---|---|---|---|---|---|---|
| OpenStreetMap (Overpass / Geofabrik) | ODbL 1.0 [V] | None | Overpass main: <10k queries and <1 GB per day. Was at capacity on 2026-11-28 [V] | Yes | Yes, ODbL share-alike + attribution [V] | Core geometry source |
| OpenGC monthly export | ODbL 1.0 for exported records [V] | None for the file [V] | One gzip file a month [V] | Yes | Yes, keep the per-record `attribution` object [V] | Best free par/yardage/hole-point enrichment |
| OpenGC API | ODbL data, paid business plan, free academic plan [V] | Key | Per plan | n/a | n/a | Not needed. Use the export |
| yardage-hub (Yardage Hub) | ODbL 1.0 [V] | Free key for API. None for the GitHub snapshot [V] | API 1,000/day 30/min [V] | Yes | Yes [V] | Good US tees/yardages/ratings |
| OpenGolfAPI | ODbL 1.0 + DbCL [V] | None [V] | Docs 1,000/day/IP. Live header said 500 [V] | Yes | Yes [V] | US par + handicap. Points only |
| TeeTime.AI dataset | ODbL 1.0 / CC BY-SA 4.0 [V] | None | Static file | Yes | Yes with both attributions [V] | Directory only |
| Wikidata | CC0 [V] | None | Query service fair use | Yes | Yes | Names and links only |
| GolfCore API | Proprietary terms [V] | Keyless until 2026-12-04, then free key [V] | Free 500/month, 10/min [V] | Only inside the app using the key [V] | No [V] | Not usable for an open offline pack. Geometry is paid [V] |
| GolfCourseAPI | Proprietary terms [V] | Free key by email [V] | Free 35 requests/day [V] | Only for the app's own users [V] | No. Bulk extraction banned [V] | Not usable. Key cannot sit in client code [V] |
| Government open data | Varies | — | — | — | — | No national golf-course dataset with holes found. Not tested [I] |

### 2.2 Notes per source

**OpenStreetMap** [V]
- Licence and attribution: https://www.openstreetmap.org/copyright and https://osmfoundation.org/wiki/Licence/Attribution_Guidelines. Text: "© OpenStreetMap contributors" linked to the copyright page.
- Golf tags: https://wiki.openstreetmap.org/wiki/Key:golf. Features used: `leisure=golf_course` outline. `golf=hole` line from tee to green with `ref`, `par`, `handicap`, optional `dist`. `golf=tee`, `golf=green`, `golf=fairway`, `golf=bunker`, `golf=water_hazard`, `golf=lateral_water_hazard`, `golf=pin`, `golf=rough`, `golf=driving_range`.
- Hole tagging: https://wiki.openstreetmap.org/wiki/Tag:golf%3Dhole.
- Overpass: https://dev.overpass-api.de/overpass-doc/en/preface/commons.html. The main instance returned "all query workers busy" (HTTP 502) on 2026-11-28. This study used the public instances at maps.mail.ru and overpass.private.coffee. Both publish no hard limit. One query at a time with a pause.
- Bulk route: Geofabrik extracts at https://download.geofabrik.de/ (ODbL). Use these for any country-scale build. Do not hammer Overpass.
- Nominatim (search): https://operations.osmfoundation.org/policies/nominatim/. Max 1 request/s. No autocomplete. No systematic queries. Pin must not call it from every phone. Use it only for one-off research or self-host.
- Tiles: https://operations.osmfoundation.org/policies/tiles/. No offline or bulk download of `tile.openstreetmap.org`. Pin should draw holes as vectors from the pack and use no basemap tiles.

**OpenGC** [V]
- Licence https://www.opengc.net/license. Terms https://www.opengc.net/terms (2026-11-18). API docs https://www.opengc.net/api-docs.
- Free monthly file: `https://api.opengc.net/api/public/export/odbl-courses.json.gz`. Export of 2026-11-20 has 31,102 ODbL courses.
- Each record carries an `attribution` object. It credits OSM, OpenGolfAPI, yardage-hub, teetime.ai, NicerGolfJournal and OpenGC. Keep it with every record.
- Records marked third-party restricted are excluded from the export.
- Terms forbid scraping the website. Use the file only. Do not crawl opengc.net pages.
- Of 31,102 courses: 9,173 have a scorecard with per-hole par. 3,657 have a non-zero yardage. 3,465 have per-hole coordinates. 16,679 are `UNVERIFIED`.
- Per-hole `coordinates` are a single point. Their meaning is not documented. In the sample they sit about 180 m from the green centre and about 74 m from the middle of the OSM hole line. They are not green centres. [V sample]

**yardage-hub** [V]
- Docs https://loopdiaries.com/developers. Data https://github.com/lukhed/yardage-hub-data.
- Attribution: "Course data from yardage-hub (lukeheide.com/sports/yardage-hub), including OpenStreetMap data (© OpenStreetMap contributors), under the ODbL."
- Snapshot 2026-11-28: 16,640 US courses, 132,498 hole rows, 5,264 tees, 91,730 tee-hole yardage rows. `provenance.csv` records the source of each field.
- US only. Points only. No geometry beyond the course location.

**OpenGolfAPI** [V]
- https://opengolfapi.org. Data https://github.com/opengolfapi/data. Licence ODbL 1.0 + DbCL.
- Bulk CSV: 16,908 US courses. Per-hole par and handicap columns. Total yardage only.
- Some fields are described as derived from GolfPass. That provenance is not clearly open. Pin should use OSM-sourced fields first. [I risk]
- API returns some non-US entries with null par.

**TeeTime.AI** [V] https://teetime.ai/data. 42,133 rows. 29,749 with coordinates. Holes on 20 rows. Par on 46 rows.

**Wikidata** [V] https://query.wikidata.org/. 2,475 items of class golf course. 2,004 with coordinates. 298 with par. 201 link an OSM way.

**GolfCore** [V] Docs https://www.golfcore.org/developers/docs/. Terms https://www.golfcore.org/terms/. Status reports 35,360 courses. Search returns par total and coverage flags without a key until 2026-12-04. The free tier allows use inside one app only. Green front/centre/back and shapes need a paid plan. Pin must not store or ship its data. This study kept only yes/no flags.

**GolfCourseAPI** [V] Terms https://golfcourseapi.com/terms. Not signed up. Its terms forbid bulk extraction and redistribution. A static PWA would expose the key.

**Henrik Davidsson OSM golf extract** [V] https://henrikdav.github.io/osm-golf-courses/. OSM-derived JSON. Only Sweden is published (541 clubs). Deliberately omits par.

## 3. Coverage

See `coverage.md` (summary) and `coverage.csv` (one row per course per source). Raw samples are in `data/` with `data/ATTRIBUTION.md`.

## 4. Green front, centre and back from OSM

Method (implemented in `scripts/build_coverage.py`, output `data/derived/green-front-centre-back.csv`):
1. Take the `golf=hole` line. Its last vertex is on the green. Its second-last vertex gives the line of play.
2. Pick the `golf=green` polygon within 15 m of the last vertex.
3. Centre = polygon area centroid.
4. Front and back = where the line of play crosses the green edge. Nearest crossing is front. Farthest is back.
5. Live distance = straight-line (haversine) distance from the phone fix to each of the three points.

Limits:
- "Front" depends on where the player stands. From a lay-up off the line it differs. A live app should recompute the crossing on the line from the player to the centre. [I]
- Pin positions are not in OSM. `golf=pin` nodes are a mapper's guess. Pin must not call any point "the flag". [V tag meaning, I usage]
- Polygon accuracy depends on the imagery and the mapper. No source states it. Expect a few metres of error on green edges. [I]
- Elevation is ignored. Distance is horizontal.

## 5. Foreground GPS in a PWA

### 5.1 What the platform gives [V]
- `navigator.geolocation.watchPosition` with `enableHighAccuracy: true`. Spec: https://www.w3.org/TR/geolocation/.
- `coords.accuracy` is the 68% confidence radius in metres (1 standard deviation). MDN: https://developer.mozilla.org/en-US/docs/Web/API/GeolocationCoordinates/accuracy. So about one fix in three is worse than the number shown.
- The spec makes requests wait while the page is hidden. Location only flows while Pin is visible.
- HTTPS and a user permission prompt are required.
- Screen Wake Lock keeps the screen on while the page is visible. It is released when the page is hidden. https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API.

### 5.2 iOS and Android limits
- No background location for web apps on either platform. Pin works only with the screen on and Pin in front. [V spec. I for exact OS behaviour]
- iOS home-screen web apps ask for permission again more often than native apps. Plan for a re-prompt. [I]
- Battery: continuous high-accuracy GPS with the screen on drains battery. Stop `watchPosition` when the page hides. Restart on return. [I]
- No access to raw GNSS, dual-frequency or RTK data from the browser. [V API surface]

### 5.3 Honest accuracy [I unless noted]
- Open sky, a modern phone and a settled fix often report 3–10 m. Trees, buildings, a cold start or a phone in a pocket often report 10–30 m or more.
- Error between the phone fix and the green point adds to the error in the green map data.
- A 5 m error is about 5 yards. Many greens in the sample are 25–35 m deep (see `coverage.md`). Front/centre/back is useful. Single-yard precision is not.

### 5.4 Rules for Pin
- Show distances rounded to the nearest yard only when `accuracy` ≤ 10 m. [I threshold, to field-test]
- Between 10 and 25 m show "±" with the accuracy. Above 25 m hide the number and show "Waiting for GPS".
- Never say "exact" or "tour-grade". Say "GPS estimate".
- Label the source of the green: "Map data" for OSM.
- Copy examples: "Centre 142". "Front 128". "Back 155". "GPS ±8 yd". "Waiting for GPS".

## 6. Storage and separation

- Course packs are open data. Player rounds are private. Keep them in separate stores. Packs can be re-downloaded and replaced. Rounds never leave the device unless the player exports.
- A pack holds: source ids, attribution lines, licence, build date, outline, holes, greens, tees, hazards, derived front/centre/back, and per-hole par/yardage with the source of each field.
- A database built from ODbL data and shared publicly must also be ODbL. Pin's own course packs are therefore ODbL. Player rounds that only reference a course id are not a derivative database. [I legal reading. Get review before launch]
- Cloudflare Pages free tier can host packs as static files. File count and size limits apply. Ship per-region packs, not one file. [I]
