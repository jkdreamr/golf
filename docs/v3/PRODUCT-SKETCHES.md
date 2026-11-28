# Course Data In Pin

**Verified now:** The prototypes load a public catalog and one 18-hole OSM yardage book. All workflows here are proposals. See [architecture](ARCHITECTURE.md) for data and confidence boundaries.

| Moment | Proposed Flow | Preserve |
|---|---|---|
| Start a round | Record → Pick Course → Confirm Holes. Offer the most recent tee and start hole if known. Use mapped numbers and pars only where confidently matched. Leave missing values blank, and let a golfer quick-start or correct a hole. | Accept 9, 18, partial and aggregate rounds. Never turn a map-derived range into an official tee yardage. Freeze the selected card with the round. |
| Revisit a course | Open a course from Journal and see the last round, source scorecards and a comparable trend. Group by stable course alias and compatible layout, tee and hole set. Allow a golfer to confirm a legacy course match. | Show denominators and sample size. Keep “no data” distinct from zero. Avoid comparing aggregate totals with detailed hole results or flatly ranking partial rounds. |
| Prepare offline | Before leaving: Save Course Pack → See Pack Ready. Offer the printable card as a backup. Let players inspect distance bands without data service. Refresh manually or between rounds. | Show last data date, download size, provenance and storage status. No public tiles, device tracking, tournament assistance, or claim of guaranteed offline retention. |
| See a Round Signature | Build an 18-position arc from recorded score relative to known par; unknown par shows raw score separately and missing and unplayed holes remain gaps. Tap a mark to open its recorded hole. Opt in to share a locally generated graphic. | A personal result derived from the recorded round, not a course rating. Leave notes, user IDs, location history and inaccessible data out of exports by default. |
| Compare Course DNA | Show a separate fixed 18-cell fingerprint: mapped par, distance band, straight or turning route, and marked hazards. Distinguish unknown from mapped absence. Version the algorithm and the source geometry; explicitly label this as layout, not difficulty or player skill. | Keep public geometry separate from private player trends. Do not change what a prior round meant after the course is remapped. |
| Rehearse 4, 7 and 12 | From offline prep, pick three holes → Rehearse. Use the range's available targets. Generate a short tee shot and approach scenario for each hole, marking map-only scenarios as hypothetical. If recorded approach distances or calibrated carry ranges exist, show those separately as “Your History” with their counts. | No fabricated historical shots or assumptions about carry. Ask the golfer to choose an obtainable target or skip. Freeze the drill inputs at start. Hand entered outcomes are not measured ball flight. |

## Example Rehearsal Card

1. **Hole 4 · Approach.** Pick a range target near the mapped shot band. Choose a club and record a hit or miss.
2. **Hole 7 · Tee Shot.** Pick a start line and landing window. If a mapped carry cannot be matched to the range, use a width-only challenge instead.
3. **Hole 12 · Approach.** Pick a second target. Rotate between the holes rather than repeating the same distance.

Show the evidence that chose each task. “Map Estimate,” “Recorded Round” and “Your Target” are distinct labels. Use personal course history to prioritize an exercise only when compatible records support it. The deterministic Practice Compiler already described in V2 is the proposed integration point; no Ask Pin provider is needed. Tournament recording remains independent of prep.
