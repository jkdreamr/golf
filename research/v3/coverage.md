# Pin V3 — course data coverage sample

46 courses. 9 regions. Collected 2026-11-28. Method and licences: `DATA.md`. Raw rows: `coverage.csv` (one row per course per source).

## How to read this
- **Y** = present for the whole course. **partial** = some holes. **total only** = course total, not per hole. **paid** = GolfCore says it has it but only on a paid plan.
- OSM counts come from the downloaded features in `data/osm/`. [V]
- Other sources were matched by OSM id where the source stores it. Otherwise by distance (≤3 km) and name similarity. Wrong automatic matches were fixed or rejected by hand (`FORCE`/`REJECT` in `scripts/build_coverage.py`). [V]
- yardage-hub and OpenGolfAPI are US only. They were tested on the 15 US courses.
- GolfCore: one keyless search per course. Only yes/no flags kept. Its terms forbid storing the data. GolfCourseAPI was not tested (key + no-redistribution terms).

## Coverage by source
Courses: 46

| Source | Tested | Matched | name | location | holes | pars | tees_yardages | hole_geometry | tee_geometry | green_geometry | fairways | hazards | green_centre |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| openstreetmap | 46 | 46 | 46 | 46 | 45 | 41 | 1 | 45 | 45 | 46 | 45 | 46 | 45 |
| opengc | 46 | 40 | 40 | 40 | 40 | 20 | 12 | 0 | 0 | 0 | 0 | 0 | 0 |
| yardage-hub | 15 | 15 | 15 | 15 | 12 | 12 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| opengolfapi | 15 | 15 | 15 | 15 | 12 | 12 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| golfcore | 46 | 44 | 44 | 44 | 44 | 44 | 44 | 41 | 0 | 41 | 0 | 0 | 41 |
| teetime | 46 | 46 | 46 | 46 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wikidata | 46 | 29 | 29 | 29 | 0 | 15 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Counts are courses with the field present (Y, partial, point or total only).

## Coverage by region

| Region | Courses | OSM holes ≥18 | OSM greens ≥18 | OSM derived centres ≥18 | OpenGC pars | OpenGC yardages | Open source full pars | OSM outline mixes courses |
|---|---|---|---|---|---|---|---|---|
| US popular | 7 | 7 | 7 | 7 | 5 | 5 | 7 | 5 |
| US municipal | 8 | 7 | 7 | 7 | 5 | 5 | 7 | 1 |
| UK/Ireland links | 7 | 7 | 6 | 6 | 2 | 0 | 7 | 2 |
| Europe | 5 | 5 | 5 | 5 | 5 | 2 | 5 | 2 |
| Japan/Korea | 4 | 2 | 2 | 2 | 1 | 0 | 2 | 1 |
| Australia/NZ | 4 | 3 | 3 | 3 | 1 | 0 | 3 | 1 |
| South Africa | 3 | 2 | 1 | 1 | 0 | 0 | 2 | 1 |
| Latin America | 4 | 3 | 4 | 3 | 1 | 0 | 3 | 1 |
| Canada | 4 | 4 | 3 | 3 | 0 | 0 | 4 | 0 |


## Green front, centre and back (OSM)
Hole lines: 1016. Matched to a green within 15 m: 990. Front and back found: 977.
Green depth along line of play (m): median 27.6, p10 20.5, p90 35.2, min 2.1, max 85.8

Per-hole output: `data/derived/green-front-centre-back.csv`. Distances there are from the second-last vertex of the hole line. They exist only to test the method.

## Accuracy spot-checks

### Against official scorecards [V]
| Course | Official card | OSM par | OpenGC par / back-tee yards | yardage-hub par / back-tee yards | OpenGolfAPI par |
|---|---|---|---|---|---|
| Rancho Park (LA municipal) | golf.lacity.gov PDF | 18/18 | 18/18 · 18/18 within 5 yd | 18/18 · 18/18 | 13/13 given (5 missing) |
| Torrey Pines South | torreypines.com card (1/2020) | 18/18 | 18/18 · 18/18 | 18/18 · 18/18 | 16/16 given (2 missing) |

Detail: `data/spotcheck.csv`. Only two official cards were machine- or eye-readable in this pass. Pebble Beach blocked the PDF. Other official pages had no scorecard text. More checks are needed before trusting any source outside the US. [V]

### Cross-source agreement (OSM vs OpenGC per-hole par) [V]
284 holes on 17 courses had par in both. 269 agree (95%).
Disagreements: nl-kennemer 8/9. nz-cape-kidnappers 17/18. us-baylands 17/18. us-encanto 17/18. us-whistling 7/18.
Whistling Straits disagrees because the OSM outline holds both the Straits and Irish courses. Agreement is consistency, not accuracy. Many of these records share an OSM origin.

## Findings
1. **OSM is the only free source with hole geometry.** 45 of 46 courses have hole lines, tees, greens and hazards. All sample courses are well known or large municipals. Ordinary courses are likely thinner. Test a random sample before launch. [V sample, I wider]
2. **Course separation is the main OSM problem.** 14 outlines hold more than one course (e.g. Bethpage 90 holes, Royal Melbourne 36, Kasumigaseki East+West). Holes need a course assignment step. Use `golf:course:name` or hole `name` tags where present. Otherwise ask the player once. [V]
3. **Per-tee yardage is the gap.** OSM `dist` appears on 1 course. OpenGC has non-zero yardage for 12 sample courses, all US or Europe. yardage-hub has it for 4 US courses. Outside the US Pin must say "Yardage unknown" or let the player enter it. [V]
4. **Par is widely available.** Open sources give full per-hole par for 40 of 46 courses. Gaps: Korea, part of Japan and South Africa. [V]
5. **OpenGC per-hole coordinates are not green centres.** Median distance to the OSM green centre is about 180 m. Median distance to the middle vertex of the OSM hole line is 74 m. Do not use them for distances. [V sample]
6. **Derived green centres work when greens are mapped.** 990 of 1,016 hole lines end within 15 m of a green polygon. Median green depth along the line of play is about 28 m. Front/centre/back is meaningful at that scale. [V]
7. **Directory sources add names, not golf data.** TeeTime.AI matched all 46 but has no per-hole data. Wikidata matched 29 and has par totals for 15. [V]
8. **GolfCore has the best closed coverage.** 44 of 46 have scorecard flags. 41 have traced geometry on paid plans. Its terms rule it out for an open offline pack. [V]
9. **Some source facts are messy.** OpenGC lists Sawgrass under a "Dye's Valley" club name. OSM tags Leopard Creek as "Championship Course". Matching needs human review per course. [V]
