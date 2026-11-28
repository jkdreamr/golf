# Golf statistic definitions

Pin calculates only from records the golfer has actually entered. An unknown value is `null`; it is not equivalent to `false` or `0`. Every rate keeps its success count, observed outcome count, and eligible opportunity count so missing data stays visible.

| Metric | Calculation | Eligibility and missing data |
| --- | --- | --- |
| Scoring | Gross strokes divided by scored holes; score-to-par is the sum of `score - par` where both are known. | Only played holes with numeric scores are included. Score-to-par additionally needs a known par. Different 9/18-hole lengths are not treated as comparable full rounds. |
| Fairways hit (FIR) | Fairway hits divided by recorded fairway outcomes. | Only played par 4 and par 5 holes are possible fairway opportunities; par 3s are excluded. An unknown fairway stays out of the observed denominator, while a recorded miss remains an outcome. |
| Greens in regulation (GIR) | GIR hits divided by recorded GIR outcomes. | Each played hole is eligible. A GIR is recorded only when the ball is on the putting green in par minus two strokes or fewer. The fringe is part of the general area, not the putting green. Unknown is excluded, not a miss. |
| Scrambling | Pars or better after a missed GIR, divided by recorded outcomes after missed GIR. | A missed GIR is eligible; an outcome is recorded only if gross score and par are known. The success condition is score less than or equal to par. |
| Putts | Entered putts divided by holes with a recorded putt count. | No putt count or first-putt distance is inferred. A recorded zero remains zero. |
| Penalties | Sum and average of entered penalty counts. | Unknown counts are excluded; a recorded zero remains zero. |

Across rounds, Pin adds hits and outcomes before dividing. It does not average each round's percentage, which would give small and large samples equal weight. `recorded / eligible` is a data-completeness indicator, not an alternate success rate. Rounds can be incomplete, and only explicitly played holes contribute.

## Source notes

- The [PGA TOUR J.J. Spaun statistics page](https://www.pgatour.com/player/39324/J.J.-Spaun/stats?webview=1) exposes source denominators: driving accuracy as fairways hit / possible fairways, GIR as greens hit / holes, and scrambling as par-or-better / missed GIR. Pin follows those opportunity-based definitions while retaining an observed count to handle a golfer's unentered stats honestly.
- The [USGA Rules of Golf definitions](https://www.usga.org/content/usga/home-page/custom-search-pages/rules/2019-golf-rules-and-interpretations/fr-definitions.html) define the putting green as a specially prepared putting surface. The [USGA course-area guide](https://rules.usga.org/courses/rules-for-teams/lessons/play-the-course-as-you-find-it-2/topic/what-are-the-areas-of-the-course-and-how-are-they-defined/) places fringes in the general area; therefore fringe is not GIR.
- The standard GIR threshold is reaching the putting surface with at least two strokes remaining to make par (par minus two strokes). Pin records GIR as an explicit user-entered outcome rather than inferring it from score or an unavailable shot location.

Pin does not claim official handicap status, strokes gained, putting-distance analysis, or causal insight. Those require data and methods beyond the supported local scorecard fields.
