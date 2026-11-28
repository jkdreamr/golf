# Pin visualization library

Review at `/viz` (or `/#viz`). The gallery uses labeled sample records, including a separate fixture set for practice and first-putt distance. It does not read or write personal history.

Import the components and prop types from `src/app/viz`.

| Component | Props | Reading |
| --- | --- | --- |
| `SeasonTerrain` | `SeasonTerrainProps`: chronological `points: ChartDatum[]`, `unit`, `target` (nullable), zero-based `activeIndex` and `onActiveIndexChange(index)`. Optional `heading`, `basis`, `displayScale`, `toPar`, `lowerIsBetter`, `showAverage`, `aggregate`, `comparison`, `onInspectPoint(id)` and `onOpenPoint(id)`. | The ridge passes through recorded points; select with mouse, touch or arrow keys. The engraved levels are equal intervals in the same plotted units, not extra observations. The dashed rolling average, if enabled, weights the last three rounds by recorded holes or opportunities. The curve between measurements is interpolation, not an estimate of unplayed rounds. The first and last measurements determine trend color when a better direction is defined. |
| `RoundSignature` | `RoundSignatureProps`: `round`, optional `selected` (zero-based; negative uses local selection), `onSelect(index)`, `size` (48, 400 default, or 600), `animate` (default false), `decorative` (for decorative thumbnails). | Hole 1 at the top, clockwise in scorecard order. The outer ridge peaks farther outward for more strokes over par, or inward under par; the radius saturates for outliers, which remain exact in the reading and table. Inner lines count putts, up to six in the graphic; the reading and table retain the exact count. An outer marker indicates recorded approach miss direction: left/right of the hole axis, short/long along it, and other centered. Marker placement is categorical, never shot distance or position. Dashed seams without a ridge indicate unrecorded holes; a dashed inner ridge shows recorded facts without a score-to-par pair. Select by bearing, touch, or keyboard. The thumbnail keeps the ridgeline only. |
| `CourseMemory` | `CourseMemoryProps`: one `layout` from `holePatterns(rounds)` in `src/stats/explorer.ts`. Give the component a new key when the layout changes. | The front and back nine share a scale. A bar above the seam is over par; a bar below it is under par. A dash is exactly even, and × is not recorded. When the layout has no score/par pairs, the chart shows strokes, not relative score. Select a hole to read its mean and recorded/eligible visits. |

### Recorded facts

- For season scoring use `summarizePerformance` and `getScoreToPar`. Normalize by recorded holes, not the scheduled round length. Use strokes across the series if any scored observation lacks par. Aggregate stroke facts can contribute to the timeline, but never supply individual holes to the signature or course memory.
- Course memory uses the engine's compatible course, tee, hole count, pars and yardages, not just course identity. Its denominator counts qualifying observations of that individual hole, not all rounds anywhere. The visit trace below each bar shows up to 12 scored visits in chronological order, left to right, then top to bottom: solid is over par, outline under par, dash even. It does not imply statistical significance or a causal explanation.
- The signature never uses unplayed values or an active tournament's hidden data. Zero putts produces zero lines; unknown putts is explicitly unknown in the selected reading and table. The download encodes the whole round, not the active cursor.
- All three instruments have conventional HTML readings and expandable tables. The SVGs never require network requests or third-party services.

### Design notes

- Visual Cinnamon and Dear Data: make the graphic a compact, decodable artifact rather than assigning an opaque performance score. One sector is one hole, with repeatable encodings for each field.
- The Pudding and Apple Charts: make the unit and scope explicit, and keep an ordinary reading and table beside the more expressive visual.
- Robinhood and TradingView: retain a crosshair and a clear selected source, with date-proportional round spacing and an immediate response to keyboard or touch. No sound or device-haptics promises.
- Taste and Uizze: engrave the data itself, not decorative backgrounds; keep one focal plate with quiet navigation and use different desktop and phone compositions for the signature.
- Emil: use direct manipulation without easing the cursor behind the input, and reserve the staggered reveal for completion. Reduced motion disables the signature reveal. The terrain inherits the existing range and cursor behavior.
- Vercel: expose meaningful slider values and source tables, use tabular numerals, visible focus and native controls for actions and disclosure.

## In the app

| Location | Instrument | What the data can say |
| --- | --- | --- |
| Game → Scoring | Plain chart, Season terrain, Before and after | The plain chart is the default; Season terrain is optional. Compared periods shows the averages, dates, contributing rounds and observed denominators. The slope gives direction only; it does not represent the size of the difference. |
| Game → Putting | Putting profile | Ladder attempts use their recorded distance. On course, only a single numeric `First putt distance` or `First putt length` field in feet plus a known, nonzero putt count can supply a one-putt outcome; there is no inferred first-putt distance. Course bands are ordered categories, not equally spaced distances. The plotted line connects observations; the band and whiskers show pointwise 95% Wilson intervals, not a prediction model or a simultaneous band. |
| Game → Approach | Miss compass | Eligible observations are known GIR misses or explicit directions with unknown GIR. The five positions are categories, not shot locations. Direction selection opens the relevant counts and source rounds. |
| Game → Distances | Distance atlas and Wedge matrix | Carry uses explicitly labeled yard measurements, not total. The atlas uses linearly interpolated empirical percentiles; a single shot cannot establish spread. Overlap is the common length of the two middle-half intervals. Matrix coverage uses the cross-product of seen clubs and swings, not a required training plan; older shots missing a club are counted separately. |
| Game → Practice | Practice consistency and Practice to course | Consistency compares the same recorded drill protocol and target. The comparison groups completed ladder attempts and recorded first-putt outcomes into the same distance bands. Distances within each band, practice conditions and data coverage can differ; neither side explains the other. Round controls affect round data; practice history follows the date filters. |
| Practice → Completion | Practice pulse | Scrub the sequence of a single drill. Unknown outcomes do not count as misses or extend a proven streak. No outcome-based claim is shown for carry-only sessions. |
| Courses | Course memory | Choose a compatible layout with at least two completed rounds. No aggregate-only round contributes hole visits. |
| Journal → Timeline | Performance timeline | Scrub local dated records, filter by activity type, and open a chosen source. Only the nearest 30 events are drawn and shown in the table at a time; the scrubber spans all matching events. Marks on the same date can overlap without losing their individual selections. |
| Journal → Year | Golf year | Twelve month sectors show completed rounds and sessions with the same annual scale. The table gives exact counts and recorded scored holes. The PNG encodes the whole selected year rather than the current month. |
| Round completion | Scorecard → signature | Known hole numbers move from two scorecard rows to their existing radial labels while contours emerge. The scorecard and selected reading are available immediately. Ordinary reviews do not replay the transition; reduced motion renders the final positions. |

### F2 design decisions

- **Taste / Yardage Book:** lead with a single plain reading; render the measured mark as the focal point. The neutral carry bars put emphasis on the median and overlap rather than coating each club in a decorative color.
- **Uizze:** replace the always-visible breakdown wall with a shallow task switcher; retain the earlier source-rich breakdowns under disclosure. Empty states name what to record rather than rendering placeholder scores. Golf Year borrows Flighty's artifact idea, not its graphics: calendar sectors derive only from actual activity.
- **Emil:** point selection, filters, scrubbing and comparison switches respond immediately. Spend the motion budget on the 240 ms completion-only scorecard fold, using transform and opacity. When reduced motion is enabled, render the same completed signature without movement.
- **Vercel:** use native select/range controls as keyboard and touch alternatives, visible selection, text and line-style distinctions, and explicit table denominators. Keep scope in the reading even when the table is closed.
