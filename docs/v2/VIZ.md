# Pin visualization library

Review at `/viz` (or `/#viz`). The gallery uses the existing labeled demo rounds. It does not read or write personal history.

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
