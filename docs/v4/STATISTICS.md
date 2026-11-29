# Pin V4 statistics

How Pin turns recorded golf into numbers. Every figure is a personal, descriptive statistic of what the golfer recorded. Pin has no licensed tour or handicap benchmark, so it computes **no strokes gained** and makes no comparison to other golfers. Comparisons are labelled as personal comparisons; hypothetical scenarios are labelled as hypothetical.

Code: `src/stats/uncertainty.ts`, `src/stats/models.ts`, `src/stats/profile.ts`, `src/intelligence/goals.ts` (`recommendFocus`), `src/intelligence/recorder-fields.ts`. Fixtures: `src/stats/profile.test.ts`, `src/intelligence/focus-v4.test.ts`, `src/intelligence/performance.test.ts`.

## Ground rules

- **Denominators are recorded outcomes.** Unknown (`null`), `0`, `false` and not-applicable are distinct. A hole with no putts recorded is not a two-putt; a missing fairway is not a miss.
- **Eligibility.** Only `complete` rounds count. In-progress and abandoned rounds are excluded. Unplayed holes are excluded.
- **Aggregate rounds** (totals only) contribute at round level (score, putts, totals for fairways and greens) and never as invented holes.
- **Every estimate carries `n`, a 95 % interval where defined, and a sample state**: `none` (n = 0), `early` (below the usable threshold) or `usable`.
- **Tournament mode** suppresses Focus, recommendations, Ask and adaptive measurements while a tournament round is being recorded. Completed tournament rounds are ordinary records.

| Usable threshold | Value |
| --- | --- |
| Hole-level rates and means | 36 holes (18 for par-type splits, scrambling and putts per green hit) |
| Round-level means | 5 rounds |
| Distance or lie bucket | 8 outcomes |
| Club or wedge target | 10 shots |

## Intervals

| Quantity | Method | Fixture |
| --- | --- | --- |
| Proportion | Wilson score, z = 1.95996 | 8/10 → 0.4902–0.9433; 0/10 → 0–0.2775 |
| Difference of proportions | Newcombe hybrid score (method 10) | 56/70 − 48/80 = 0.200, 0.0524–0.3339 (Newcombe 1998) |
| Mean | Student t, df = n − 1 (normal beyond df 30) | [1,2,3,4,5] → 3, 1.0368–4.9632 |
| Difference of means | Welch, df floored | [2,4,6] − [1,2,3] = 2 ± 4.303·√(5/3) |

Intervals describe sampling uncertainty in the golfer's own records. They do not account for course, weather or conditions, or account for holes clustering within rounds. The normal critical value used above 30 degrees of freedom gives a narrower interval than using the exact t value.

## Progressive profile (`performanceProfile`)

This is a tested data API, not a shipped screen. Workstream E owns the Trends presentation: pass completed personal rounds and practice sessions to `performanceProfile`, render its descriptive buckets when a model is withheld, and gate the surface during tournament recording. Club totals can already use explicit practice measurements from the club-gapping drill; any future on-course total input should be coordinated with Workstream B, not inferred.

The data tier is chosen from what exists, never from settings:

| Tier | Trigger | Sections available |
| --- | --- | --- |
| Score only | Scores only | Scoring per 18, by par |
| Standard | Any putts, fairway, green, penalties or aggregate totals | + driving, approach, short game, putting |
| Detailed | Any approach distance, approach lie, first-putt distance or penalty type | + approach by distance and lie, putting by distance, expected putts |

Definitions:

- **Score to par per 18.** Per round, Σ(score − par) over holes with both recorded × 18 / holes scored. Needs 9+ scored holes. Aggregate rounds: (strokes − par) × 18 / holes played.
- **Score to par by par.** Mean (score − par) over holes of that par.
- **Fairways.** Hits / recorded fairway results on non-par-3 holes. Aggregate totals add their own hits and recorded counts. Miss directions are tallied, not inferred.
- **Penalties per 18.** Mean penalties per hole with penalties recorded × 18, with a t interval. **Penalty holes**: share of recorded holes with one or more penalties. Penalty type is tallied when recorded.
- **Greens in regulation.** Hits / recorded GIR. **Approach by distance**: GIR rate and score to par for holes with a recorded approach distance in 0–75, 76–100, 101–125, 126–150, 151–175, 176–200, 200+ yd. Coverage (holes with a distance / holes played) is reported beside it. **By lie**: same, grouped by the recorded lie label.
- **Scrambling.** Holes with GIR = false and score and par recorded; success is score ≤ par. Split by recorded approach-miss direction.
- **Putting.** Putts per 18 needs every played hole to have putts. Putts per green hit, one-putt rate and three-putt rate (3+) use holes with putts recorded.
- **Make rate by first-putt distance.** One-putt share in 0–3, 3–6, 6–10, 10–15, 15–20, 20–30, 30+ ft (lower bound exclusive above the first bucket). Holes with 0 putts are excluded.
- **Expected putts by distance.** Mean putts in each distance bucket, with a t interval.
- **Club distances.** Practice club-gapping carry and explicit total distance are summarized independently in yards: mean with t interval, median, SD, p10, p90, IQR and range (5+ shots for p10, p90, IQR and range). If no valid totals were recorded, `totalDistance` is null; carry never substitutes for total. Legacy-inferred practice snapshots are excluded.
- **Wedge calibration.** Per target, swing and club: bias = mean(carry − target) with t interval (positive = long), mean absolute error, and share within ±5 yd (Wilson).
- **Competitive versus casual.** A personal comparison of round-level score to par per 18, GIR rate and putts per 18. Competitive includes tournament rounds. Differences use Welch and Newcombe intervals. Marked comparable only with 3+ rounds with score in each group. Differences are associations; course, tees and conditions may differ.

## Guarded models (`validateModel`)

Two per-golfer models are permitted: expected putts by first-putt distance (non-decreasing) and one-putt probability by distance (non-increasing).

1. **Fit.** Bucket means are shrunk toward the pooled mean with 4 pseudo-observations, then made monotone with weighted pool-adjacent-violators (weights n + 4). Empty buckets take the nearest fitted neighbour.
2. **Sample-size guard.** 40+ outcomes, 3+ buckets with 8+ outcomes, 5+ separate rounds or sessions. Otherwise status `insufficient` with the reason.
3. **Out-of-sample validation.** Grouped 5-fold cross-validation: whole rounds or sessions are dealt to folds, so no round trains and tests the same fold. The baseline is the training-fold overall mean. Loss is mean absolute error for putts and Brier score for make probability.
4. **Release.** Only `validated` models (model loss < baseline loss) are returned. `not-better` and `insufficient` return no model. Descriptive buckets are returned separately.

Validation results on the fixtures in `src/stats/profile.test.ts` (8 rounds × 10 putts):

| Fixture | Loss | Model | Baseline | Status |
| --- | --- | --- | --- | --- |
| Putts rise with distance | MAE | 0.288 | 0.560 | validated |
| Same data, one-putt probability | Brier | 0.066 | 0.240 | validated |
| Putts unrelated to distance | MAE | 0.500 | 0.500 | not-better (withheld) |
| 20 outcomes | — | — | — | insufficient: "20 of 40 outcomes needed" |

Fitted expected putts for the first fixture: 1.14 (0–3 ft), 1.23, 1.54, 1.90, 1.90 (empty, from neighbour), 1.94, 2.34 (30+ ft). The legacy putting comparison (`puttingProfiles`) returns descriptive course and practice buckets only.

## Focus prioritisation (`recommendFocus`)

Candidate goals: fewer three-putts, fewer penalties, more fairways, more greens, more scrambles, shorter lag leaves, wedge distance.

For each goal:

| Factor | Definition |
| --- | --- |
| Current | Recent value: last 5 eligible rounds of the latest eligible round length (last 3 compatible practice sessions). A round needs 9 recorded holes, 5 recorded tee shots or 3 recorded scramble outcomes, depending on the goal. |
| Reference | The golfer's target if set; otherwise their **better rounds**: the 25th percentile of per-round values for lower-is-better goals, 75th for higher (5+ eligible rounds from the same length cohort). Frequency and the scoring association use that same cohort. Practice goals use earlier sessions. |
| Gap | Current − reference in the improving direction. |
| Frequency | Opportunities per 18: holes, par-4/5 tee shots, or missed greens. |
| Scoring relation | **Direct arithmetic**: one stroke per three-putt avoided or penalty stroke avoided. For scrambling, the hypothetical scenario assumes one stroke per additional save: gap × missed greens per 18. **Association**: for greens and fairways, strokes = gap × opportunities per 18 × (mean score to par when missed − when hit), only with 10+ holes on each side; labelled "an association, not a measured cause". **Practice**: no scoring link. |
| Confidence | n / (n + 36), a shrinkage weight on recent holes. |
| Trend | Recent versus the earlier baseline: worse, steady, better or unknown. |
| Trainability | 1 for putting, penalties, scrambling and wedges; 0.8 for greens and fairways. |
| Practice fit | The next step's place is available and the time is at least 15 min. |

Priority = strokes × confidence × trend weight (1.2 worse, 1 steady, 0.8 better) × trainability × (1 if it fits practice, else 0.6). Practice-only goals score 0.1 × relative gap, so any on-course estimate ranks first.

**These weights are design choices that order candidates. They are not validated effects, and the stroke figure is a personal arithmetic estimate, not strokes gained.**

A goal is recommended only when its evaluation is sufficient (36 comparable outcomes, 18 per period; 30 practice attempts, 10 per period), the gap is positive and a strokes estimate exists (or it is a practice goal). Others stay selectable with "Not enough records yet".

The Focus screen shows one recommendation first: what, why, evidence and a next step. Wilson 95% intervals are shown for proportions, including three-putts scaled per 18; Focus withholds intervals on penalty counts (which can exceed one per hole) and practice means. A step shows the saved time and the needed place, or says which place is missing. Focus passes the selected minutes to the practice compiler; the default compiler selects existing drills rather than timing them. The golfer can start, dismiss or replace the recommendation, or write their own focus. An own focus has no computed reading and never feeds analytics.

Fixtures (`focus-v4.test.ts`): 12 rounds, 7 with one three-putt then 5 with three. Reference 1.0, current 3.0, gap 2.0, strokes 2.0, confidence 90/126, trend worse, priority 2 × 0.714 × 1.2 = 1.714. Steady penalties stay selectable, including when five old nine-hole rounds would have produced a false gap. Two penalties per hole produce 36 per 18, with no binomial interval.

Upcoming-course relevance is not used: Pin has no upcoming-round data yet.

## Adaptive scorecard and recorder fields

Focus may propose one temporary measurement (first-putt distance for three-putts, approach distance for greens, penalty type for penalties). Nothing changes until the golfer approves it. A review reminder appears after five completed rounds; retirement is manual. Reactivating a retired measurement uses the same field ID, keeps past entries, and restarts the review period. Only one measurement can be active at a time.

`src/intelligence/recorder-fields.ts` exposes the recorder contract:

```ts
registerRecorderFieldProvider(id, ({ round, approved }) => [{ field }]): () => void
resolveRecorderFields(round, approvedRequests): RecorderField[]
useRecorderFields(round): RecorderField[] // src/app/focus/use-recorder-fields.ts, live
```

Template fields come first, then provider fields; duplicate ids keep the first definition. The built-in `focus` provider adds approved requests and is empty in tournament mode. Approval explains the reason in Focus. In the recorder, the resolved fields appear in More with no setup after approval; opening More is still an extra tap. Values save to `hole.customValues[field.id]`, which `roundFacts` reads as first-putt feet, approach yards, approach lie and penalty type.

No Dexie schema change was needed. New Focus state (`own`, `practice`) is optional JSON in the existing `pin.focus` setting, and V3 state without these fields reads unchanged.
