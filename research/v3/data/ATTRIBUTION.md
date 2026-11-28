# Data in this folder

Sample data for the Pin V3 study. Collected 2026-11-28. Research use. Each file keeps its source licence.

| Path | Source | Licence | Attribution |
|---|---|---|---|
| `osm/*.json` | OpenStreetMap via Overpass API (query stored in each file as `pin_query`) | ODbL 1.0 | © OpenStreetMap contributors. https://www.openstreetmap.org/copyright |
| `derived/green-front-centre-back.csv` | Computed from `osm/` | ODbL 1.0 (derivative database) | © OpenStreetMap contributors |
| `opengc-sample.json` | OpenGC monthly export 2026-11-20 | ODbL 1.0 | Keep the `attribution` object of every record. File-level notice is in `licence` |
| `yardage-hub-sample-*.csv` | yardage-hub snapshot 2026-11-28 | ODbL 1.0 | Course data from yardage-hub (lukeheide.com/sports/yardage-hub), including OpenStreetMap data (© OpenStreetMap contributors), under the ODbL |
| `opengolfapi-sample.csv` | OpenGolfAPI US bulk CSV v1.0 | ODbL 1.0 + DbCL 1.0 | Contains data from OpenGolfAPI (opengolfapi.org). © OpenStreetMap contributors |
| `teetime-sample.csv` | teetime.ai Open Golf Course Dataset | ODbL 1.0 / CC BY-SA 4.0 | © OpenStreetMap contributors (ODbL), © Wikipedia contributors (CC BY-SA). Compiled by teetime.ai |
| `wikidata-sample.json` | Wikidata Query Service | CC0 | Wikidata |
| `spotcheck.csv`, `par-consistency-osm-vs-opengc.csv` | Comparison results from this study | ODbL 1.0 (contains facts from the above) | As above |

Licence text: https://opendatacommons.org/licenses/odbl/1-0/

Not stored on purpose: GolfCore and GolfCourseAPI responses. Their terms forbid redistribution.
No player data is in this folder.
