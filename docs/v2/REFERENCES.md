# Reference decisions for Pin V2

Browser evidence: [contact sheet](refs/contact.jpg), [primary captures and URLs](refs/manifest.jsonl), [second-look frames and status](refs/details.jsonl). Older first-party App Store/help captures are copied as `*-app.png`; their provenance is in [the v4 notes](../pin-research/v4/v4-notes.md). Public web pages and published app screenshots show hierarchy and available affordances, not proof of native gesture or motion timings. Proposed timing is from Emil's standards and will be verified in Pin. No paid retrieval, assets or API.

## Product

| Reference | Two or more techniques to carry into Pin |
|---|---|
| [Dusk Bot](refs/dusk.jpg) | Show a recognizable working surface right after the headline → desktop hero; compress navigation while leaving the primary task spacious → Game workspace. |
| [Grok Bot](refs/grok-detail.jpg) and [case study](refs/grok-case-detail.jpg) | Architecture based on a persistent entity rather than a page → resumable round and session routes; colocate the entity's context and controls → selected-record sidecar; explain those primitives through one repeatable action in the demo. |
| [Apple](refs/apple.jpg), [AirPods](refs/airpods-mobile-detail.jpg) | One object/message sets each chapter → one scorecard transformation in the landing; compose portrait hero separately → quick touch demo, not a shrunken desktop; large typography with restrained chrome. |
| [Apple HIG](refs/hig.jpg) | System-level guidance rather than a visual exemplar: reflow navigation by platform and size → adaptive app shell; distinguish meaningful progress from loading ornament → import and initialization. |
| [Linear](refs/linear-detail.jpg) | Put filters and selectors beside their object → Game inspector; retain dense but aligned list rows → desktop Journal and import tables. |
| [Raycast](refs/raycast-detail.jpg) | Reveal keyboard hints with the action, not in a separate learn page → course picker and table; surface recents before search results → saved-course quick start. |
| [Flighty](refs/flighty-mobile-detail.jpg), [app](refs/flighty-1-app.png) | One live-status marker near the hero → active-session bar; compact history with date and decisive status → Journal. |
| [Robinhood](refs/robinhood-stock-official-chart-app.png) | Range and plotted reading share an obvious focal order → Game; keep direct pointer readout adjacent without asking the user to decode axes → Game cursor; never imply stocks-like intraday frequency. |
| [Strava](refs/strava-1-app.png) | Activities remain primary timeline entities → Journal; use truthful compact activity context and drill-through → Round and Practice detail, never invent GPS tracks. |
| [Hevy](refs/hevy-detail.jpg) | Tight rows organized as exercise/set rather than generic forms → Practice multi-drill flow; restore plan/previous context on repeat → routine snapshots and comparable results. |
| [Bevel](refs/bevel-1-app.png) | Use one strong number and label with progressive context → Home focus; match the visualization to its measure → practice distributions and consistency. |
| [Copilot](refs/copilot-1-app.png) | Tight labeled hero chart with rich details below → Game desktop; restrained semantic highlights → actual directional changes only. |
| [Oura](refs/oura-1-app.png) | Concise summary plus a source-data path → deterministic observations; rhythm of major insight / smaller support → returning Home without bento. |
| [WHOOP](refs/whoop-1-app.png) | Published app frame reused because [site blocked](refs/whoop.jpg): give trend a baseline → Game comparisons; reserve pronounced color for a real state → scoring and practice. |
| [Things](refs/things-detail.jpg) | Group by what is next, not setup metadata → Home; obvious hierarchy inside a plain list → Journal dates and actions. |
| [CleanShot X](refs/cleanshot.jpg) | Show tool doing the job → landing recording demo; make secondary utilities contextual → export and printable sheet. |
| [Apple Health](refs/health.jpg), [Fitness](refs/fitness-1-app.png) | Health pairs a reading with specific context → Game sample sizes; Fitness uses a repeatable activity structure and a completion moment → Practice and Round Signature. |
| [Stocks](refs/stocks-1-app.png), [Weather](refs/weather.jpg), [Numbers](refs/numbers.jpg) | Stocks uses trend shapes with compact names → comparison rows; Weather uses progressive detail for forecasts → metric panels; Numbers support is not an app view, but the desktop table target is predictable keyboard movement plus visible headers and validation. |
| [Nike Run Club](refs/nike.jpg), [Strong](refs/strong.jpg) | Commit to a clear first-session action → Home Practice path; make “repeat last” a primary workflow and emphasize previous values at entry → Practice Studio. |
| [Spotify](refs/spotify.jpg), [Arc](refs/arc-1-app.png), [Masters](refs/masters.jpg) | Spotify's persistent-player pattern is the model for resume across routes (web player screenshot did not reveal an active session); use Arc's compact pinned vs transient hierarchy for desktop sidebar; Masters blocked, so no Masters-specific claim or adoption. |

## Creative

| Reference | Transfer into Pin |
|---|---|
| [Inspora](refs/inspora.jpg), [Godly](refs/godly.jpg), [Awwwards](refs/awwwards.jpg) | Separate section-scale composition from detail-level styling → landing review; build a decisive headline and one dominant artifact on the same alignment system. Sparse gallery frames are discovery links, not proof of motion. |
| [Scrolltide](refs/scrolltide.jpg), [Transitions.dev](refs/transitions.jpg) | Tie a single reveal to to actual reading position rather than auto-playing → desktop story; preserve stable layout and provide a no-motion version → any chart/scorecard transition. |
| [HorizonX](refs/horizonx.jpg), [Rare UI](refs/rareui.jpg) | Intentional grouping before window decoration; spend visual novelty on one special interaction (scorecard transformation), not recurring controls. Do not import components or shader packs. |
| [Emil](refs/emil.jpg) | Small feedback before expressive motion → Record and Practice buttons; interruptible directional movement rather than repeated or blocking entrances → holes and sheets. |
| [Poolsuite](refs/poolsuite-detail.jpg), [Nothing](refs/nothing.jpg) | Carry one visual language across branded marks and data → scorecard geometry and launch; use a distinctive display rhythm but sober controls. |
| [Lusion](refs/lusion-detail.jpg), [Basement](refs/basement-detail.jpg), [Active Theory](refs/active-theory.jpg) | One staged camera-like reveal on desktop hero, with a plain useful first paint; use a single physical motif rather than decorative scenes everywhere. Active Theory frame did not expose enough to judge specific choreography. |
| [Refero](refs/refero.jpg), [Mobbin](refs/mobbin.jpg), [Land-book](refs/landbook.jpg) | Organize review by state/platform rather than brand examples → QA board; compare onboarding/action/empty independently. Land-book blocked. |

## Golf

| Reference | Transfer into Pin |
|---|---|
| [BirdieNote](refs/birdienote-detail.jpg) | Treat a note as a first-class golf action, and keep round/shot context attached when available → typed Journal and annotation link. |
| Accel Golf, Golf Tournament Stats, Divot | [Attempt logs](refs/details.jsonl): redirect interrupted the public capture. No UI-backed findings claimed; proposed requirements remain aggregate import, explicit stat units and efficient score entry. |
| [Shot Pattern](refs/shot-pattern.jpg), [Arccos](refs/arccos.jpg) | Pair a visualization with the decision it supports → approach direction vs next drill; a visual claim needs actual measurements, so no implied tracking or fabricated spatial dispersion. |
| [TheGrint](refs/thegrint.jpg), [18Birdies](refs/18birdies.jpg) | Familiar course/tee/scorecard vocabulary and a clear distinction between live score and analysis → fast entry and contextual review; omit GPS and handicap promises. |
| Golfer discussions | GolfWRX blocked; Reddit displayed a challenge. No community observation inferred. The existing manual stats/PIN audit supplies baseline workflow evidence; add golfer usability sessions before final validation. |

## Enforced skill rules

- **Taste**: name the page kind, equal content edges, one idea and one actual UI specimen per hero, no ornamental captions; independently inspect 390/768/1024/1440. Keep a restrained entrance and one purpose-built moment for marketing. Product recording motion follows the user's immediate-feedback rule instead of site choreography.
- **Emil Design Engineering / Animate / Review Animations**: explicitly justify purpose and frequency; no animation on keystroke or data commit, 160 ms transform press feedback, 150–250 ms interruptible UI transition, no `scale(0)` or easing into urgent feedback. CSS transform/opacity first, reduced-motion and pointer gating, static alternatives to all gestures. Final review tabulates issue, fix, and Approve/Block with file lines.
- **Uizze UI Design / Anti-UI-Slop**: design contract before code; task, selected/empty/error/loading/recovery states; actual rendered checks at the requested widths; default UI only when a control earns its place. Public references only; no paid MCP. No finish gate claim on intentionally static concepts.
- **Vercel**: consult bundled pinned rules, review visible focus and safe areas, keyboard reachability, aria labels, 44px important controls, numeric typography, non-color-only distinctions, responsive overflows, reduced motion, preserved routing state, and recovery for destructive actions. Final findings in path:line format.
