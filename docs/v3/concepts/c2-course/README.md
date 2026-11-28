# Pin Course

Open [index.html](index.html) directly, or serve this directory as static files. It runs without a build, external fonts, art requests, login, or a connection. The prototype stores one current round and the last finished round in this browser; it does not touch Pin's app storage.

## Visuals

| Screen | 390 × 844, day | 390 × 844, night | 1440 × 900, day | 1440 × 900, night |
| --- | --- | --- | --- | --- |
| Play | [Day](visuals/play-390-light.png) | [Night](visuals/play-390-dark.png) | [Day](visuals/play-1440-light.png) | [Night](visuals/play-1440-dark.png) |
| Hole recorder | [Day](visuals/recorder-390-light.png) | [Night](visuals/recorder-390-dark.png) | [Day](visuals/recorder-1440-light.png) | [Night](visuals/recorder-1440-dark.png) |
| Hole complete | [Day](visuals/hole-complete-390-light.png) | [Night](visuals/hole-complete-390-dark.png) | [Day](visuals/hole-complete-1440-light.png) | [Night](visuals/hole-complete-1440-dark.png) |
| Round summary | [Day](visuals/round-summary-390-light.png) | [Night](visuals/round-summary-390-dark.png) | [Day](visuals/round-summary-1440-light.png) | [Night](visuals/round-summary-1440-dark.png) |

[References](visuals/reference-board.jpg) · [Side-by-side](visuals/side-by-side.jpg) · [Tap and fly-through sequence](visuals/interaction-strip.jpg)

The [source list](references/sources.json) links the original work. Playwright captured DailyMe and ten other Dribbble shots from their CDN because the public shot pages returned empty 202s. Mobbin's public category previews exposed Apple Weather, (Not Boring) Weather, Strava, and Runna without a library login. Reference art is research only; the playable prototype draws its own terrain.

## Design passes

| Workflow | What changed in the prototype |
| --- | --- |
| Impeccable · critique, audit, distill, polish, animate | The first render clipped the far bank and putt row. Fit the viewport before polishing. Remove the keypad and redundant navigation; keep contrast-safe focus rings, draft recovery, touch targets, real stat distinctions, and opt-out movement. No detector waivers. |
| Emil · Apple Design, Mobile Native, Gestures, Choreograph, Animate | One activation per target, immediate press feedback, and spring return. The route and number update together. Finish brings in the medal after the course becomes quiet; Next Hole flies off the old green while the next tee resolves. Escape from camera work is always possible through navigation, and Reduce Motion cuts to the destination. No drag requirement. |
| Hallmark | Reviewed Ribbon's machined-canvas light/night material, kept the requested system font, and made the course the signature instead of adopting a theme's page furniture. Checked the source and rendered page with the app/atmospheric floor. |
| Taste | Opening screen has one scene and one action. The 1440 composition is a lateral score-and-course spread, not a phone mockup centered on a desktop. |
| Uizze | Worked from the existing Play entry and its distinctions between unknown, no, and zero. Compared real iOS screens; used the Overdrive guidance only for the hole-to-hole camera, not ordinary inputs. |
| Unslop | Tightened copy, type, spacing, icons, and optics; neutral controls defer to the illustration and its ball, flag, and shoreline. No stock course image or decorative card inventory. |
| Anti-slop | Replaced stacked boxes and repetitive entry rows with a single spatial layer. Kept a conventional, legible table only where scanning scores is the job. |
| Vercel Web Interface Guidelines | Semantic targets and buttons, named utilities, visible focus, polite score announcements, reduced motion, no viewport zoom lock or external media. |
| UI UX Pro Max | Ran its design-system search for sports scoring, mobile, and immersive topography. Kept the one focal object, readable targets, and mobile checks; rejected team red and web fonts because they conflicted with the requested direction. |
| Awesome Design MD · Apple | Applied the photography-first hierarchy to an original rendered object: tight display type, quiet utility actions, a hairline rule, and depth concentrated under the diorama. |

Pass one fixed the clipped rough and green controls, the putt row, and focus contrast. Pass two restored canopy shading in both projections, repositioned the hole-complete score so the flag remained visible, added an outgoing and incoming camera, and enabled a thumb-reachable Putts control without forcing a green result.

### Recorder iteration

The terrain’s painted fairway, rough, green, and fringe became the actual targets. The current zone gets a tint and a single quiet label off the terrain. Tee and missed-green taps drop the ball at the landing point; the green tap seats it at the flag. Tap the plus dot on the green to add a putt, or the last filled dot to undo one. The footer adds a putt and shows the recorded count, including scores beyond the four visible green marks. Removing the last one records zero; untouched putts remain unknown.

| Workflow | Recorder pass |
| --- | --- |
| Impeccable | Critique identified the floating controls as both a visual and hit-testing conflict. Distill removed the chip and number row entirely; audit and polish checked the spatial targets, label clearance, and keyboard states; animate gave the landing a spring without slowing input. |
| Emil | Apple Design and Mobile Native kept the target under the finger; Gestures used a single direct tap with no mandatory drag; Choreograph kept the zone tint and score update together; Animate moved the ball and faded the new putt mark, with immediate reduced-motion states. |
| Hallmark | Retained the custom terrain material and checked the atmospheric app floor again. The map controls no longer introduce a second surface over the course. |
| Taste | Kept one focal object and removed the five equal-weight labels competing with it. |
| Uizze | Re-audited the iOS touch path; the putt targets live on the green with a separate thumb-reachable action at the bottom. |
| Unslop | Replaced pill styling with the actual geographic silhouette. The one selection label is outside the land. |
| Anti-slop | Removed the floating keypad and used the color of the ball, not another set of controls, to indicate selection. |
| Vercel | Named keyboard-operable SVG controls, visible focus, and maintained focus when removing the last putt. |
| UI UX Pro Max | Rechecked mobile target sizes and tap distance; the small green marks have larger transparent hit areas. |
| Awesome Design MD · Apple | Kept the cinematic object in front and the text and secondary action quiet. |

Impeccable found zero issues in the source and the active recorder at 390 and 1440. Hallmark reported 0 FAIL, 23 REFLEX, and 0 WARN; the reflexes are spacing advisories. Six Playwright tests passed across iPhone light and desktop Safari dark. WebKit re-captured all 16 screens and the six-frame strip, with no viewport overflow or page errors. Verification used Linux WebKit, not physical iOS hardware.

Juniper Ridge is fictional, with 18 named holes, a par of 72, and illustrative terrain variations, not GPS data. A green tap seeds approach strokes from par; a missed-green tap seeds one more. The golfer can always use the stroke correction controls for the actual total. Unrecorded stats stay unknown in the summary.
