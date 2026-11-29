# Pin V4 — The definitive personal golf companion

Repository: https://github.com/jkdreamr/golf

Current production: https://pin-golf.pages.dev/#play

V3 integration branch: devin/pin-v3-integration

Primary competitive reference: https://www.clippd.com/

## 0. Mission and working instructions

Act as a world-class founding product engineer, golf product specialist, statistical engineer, creative director, data visualization engineer, and design engineer.

Turn Pin V3 into a genuinely exceptional, release-ready golf application.

This is an incremental product evolution, NOT another complete rebuild.

Inspect the latest repository, deployed application, ongoing work, branches, and existing architecture before making changes. Verify which revision is actually deployed.

Preserve working functionality, user data, excellent existing design decisions, and completed work.

Do not duplicate existing features or unnecessarily rewrite reliable components.

Use parallel agents where beneficial, but maintain one cohesive product vision and clear architectural ownership.

Maintain zero additional operating costs. Do not purchase services, enable billing, or introduce developer-funded AI inference.

## 1. Product vision

Pin should become the application golfers instinctively open before a round, on the course, at the range, after playing, and when reviewing their improvement.

Build around:

**Play → Understand → Practice → Improve.**

Pin is not:

- Another generic golf scorecard.
- A spreadsheet disguised as an application.
- A complicated professional analytics dashboard.
- A generic AI golf chatbot.
- A collection of disconnected features.

Pin is a personal golf companion that connects the courses golfers play, their actual abilities, their practice, and their accumulated history.

The experience should be remarkably simple, with sophisticated technology underneath.

Our competitive advantages should be:

- Effortless, flexible recording.
- Progressive performance intelligence.
- Course-aware personalized practice.
- Extraordinary interactive visualizations.
- Personal data ownership.
- Beautiful, cohesive mobile and desktop experiences.
- Accessible, free-first functionality.

## 2. Competitive research

Conduct a focused comparison with Clippd:

https://www.clippd.com/

Study its actual documentation, publicly accessible product demonstrations, Shot Quality, Player Quality, CASE algorithm, What To Work On, capture modes, practice planning, Trackman integrations, coach reports, and performance visualizations.

Also investigate:

- Arccos
- Shot Pattern
- DECADE Golf
- Golfshot
- 18Birdies
- BirdieNote
- Golf Tournament Stats
- Break X Golf
- Divot
- CORE Golf
- Upgame
- TheGrint
- TrackMan

Identify specific workflow and analytical advantages worth adopting.

Do not simply copy competitors or attempt to match every feature.

Clippd has sophisticated professional shot-level analytics and proprietary benchmark data. Do not pretend Pin can reproduce validated equivalent models without suitable evidence.

Our goal is to create a more accessible, simpler, more visually compelling, and more useful everyday golf improvement experience.

## 3. Audit and simplify V3

Start by exercising every major workflow in the current application.

Test fresh users, returning users, casual golfers, competitive golfers, practice-only golfers, spreadsheet users, mobile users, and desktop users.

Identify and fix confusing workflows, redundant screens, unnecessary fields, excessive interactions, inconsistent navigation, and incomplete functionality.

Specific areas to investigate:

- The current regional course catalog and limited mapped-course coverage.
- Manual tee selection and incomplete verified scorecards.
- Whether repeated-course quick starts preserve catalog identifiers, layouts, tees, and preferences.
- Whether nine-hole courses incorrectly offer unsupported layouts.
- Whether adaptive scorecard measurements are genuinely convenient to record.
- Whether score-only recording can become a true one-tap workflow.
- Whether aggregate-only completed rounds are easy to enter.
- Whether practice recommendations go beyond copying predefined drills.
- Whether useful analytics are unnecessarily hidden inside History or secondary views.
- Whether the visualization gallery duplicates features that should be integrated into actual workflows.
- Whether AI settings expose too much technical complexity.
- Whether browser-stored API credentials create unacceptable security risks.
- Whether current documentation and QA reports accurately describe V3.

Do not remove useful existing functionality simply because it is advanced.

Instead, simplify its presentation and make complexity optional.

## 4. Final information architecture

Keep three primary destinations.

### Play

Find a course, prepare for a round, record or resume a round, and explore course information.

### Practice

Start today's recommended session, repeat a routine, complete a benchmark, or rehearse an upcoming course.

### Game

Understand performance, explore statistics, compare results, inspect club profiles, review progress, and access historical rounds, practices, and notes.

Consider renaming History to Game if usability testing supports it.

Integrate Focus, Journal, Bag, Passport, experiments, and AI within relevant workflows.

Do not create separate permanent tabs for every feature.

Keep Settings and advanced data management secondary.

Every screen should have one obvious primary purpose.

Returning golfers should immediately see an active session, recent course, favorite routine, or relevant next action.

## 5. Course database — critical foundation

Expand V3's existing course catalog substantially.

The previously inspected implementation contained 36 Bay Area courses and three mapped courses. Verify current coverage before beginning.

Investigate legitimate sources:

- OpenGolfAPI: https://opengolfapi.org/
- OpenStreetMap: https://www.openstreetmap.org/
- OpenGC: https://www.opengc.net/api-docs
- Yardage Hub: https://github.com/lukhed/yardage-hub-data
- GolfCore: https://www.golfcore.org/developers/
- Other suitable open or free golf datasets.

Download and evaluate representative data where permitted.

Compare actual coverage, accuracy, scorecard completeness, tee information, course ratings, slopes, geometry, licensing, attribution, redistribution permissions, and maintenance requirements.

Prefer downloadable, versioned datasets and lightweight static course assets over fragile per-request API dependencies.

Aim for broad US coverage first, followed by international expansion where reliable data is available.

Support:

- Fast course search by name and location.
- Recent and favorite courses.
- Correct course identity and duplicate resolution.
- Verified tee selection.
- Available hole pars and tee-specific yardages.
- Nine-hole and eighteen-hole layouts.
- Appropriate course rating and slope information when available.
- Manual corrections and custom-course fallback.
- Offline course packs.
- Clear data provenance and coverage indicators.

Distinguish courses that are searchable, have verified scorecards, and have detailed geometry.

Never invent missing course information.

Keep public course data separate from private golfer records.

Respect ODbL and other applicable licensing requirements. Do not misuse public map tile servers or exceed service restrictions.

Test coverage against a representative set of ordinary and prominent courses.

Do not advertise nationwide or worldwide completeness unless demonstrated.

## 6. Course Atlas and personal yardage books

Develop V3's mapped-hole experience into a signature feature.

Render actual available course geometry through beautiful custom vector illustrations.

Explore:

- Interactive overhead course layouts.
- Individual hole illustrations.
- Greens, fairways, tees, bunkers, and water features.
- Verified distances and mapped hazard information.
- Offline preparation packs.
- Private hole notes.
- Historical personal performance.
- Beautiful printable yardage books.

Create a sophisticated visual language inspired by modern cartography, architectural drawings, editorial design, and premium golf yardage books.

Do not make this look like a generic map application.

Investigate foreground GPS distance measurement where technically feasible and supported by reliable geographic coordinates.

Clearly distinguish static mapped distances, live measured distances, and hypothetical targets.

Do not promise survey-grade accuracy, accurate pin locations, background GPS tracking, or automatic shot detection.

Keep GPS optional and request location only when necessary.

Respect applicable competition rules. Disable prohibited analytical assistance during tournament recording and do not claim universal tournament compliance.

## 7. Effortless recording

Make recording Pin's strongest everyday usability advantage.

Support three progressively deeper experiences.

### Quick — Pocket Mode

Allow one-tap score recording and automatic advancement to the next hole.

Support all valid scores, immediate undo, editing, autosave, and interruption recovery.

No unnecessary putt fields, configuration, or mandatory statistics.

### Standard

Record score, putts, and selected optional statistics.

Remember the golfer's preferences and expose their chosen fields directly.

Support custom templates and adaptive measurements without burying essential fields in secondary menus.

### Detailed

Introduce optional shot-level capture for serious golfers.

Support available information such as:

- Club.
- Starting and finishing distance.
- Starting and finishing lie.
- Shot type.
- Penalties.
- Actual measured coordinates where explicitly supplied.
- Relevant notes.

Do not require all measurements.

Allow golfers to enrich completed rounds afterward.

Permit individual shots to be inserted, edited, reordered, or deleted without forcing the golfer to reconstruct the remaining sequence.

Reconcile shot-level and hole-level totals carefully. Flag inconsistencies rather than silently overwriting data.

Preserve existing round schemas through safe migrations and extensible shot records.

### Additional recording improvements

Provide an obvious aggregate quick-round flow.

Someone who only remembers that they shot 82 with 34 putts should be able to save that information within seconds.

Never fabricate individual hole scores.

Improve spreadsheet paste, post-round entry, printable sheets, and natural-language capture where feasible.

Investigate fixed-template offline scorecard scanning only if it materially reduces friction and can be reliably validated.

Target:

- Returning-course setup in approximately 1–3 actions.
- Basic hole recording in one primary action.
- Aggregate round entry in under 30 seconds.
- Reliable offline saving and recovery.

Measure actual workflows.

## 8. Personal performance engine

Close the meaningful analytical gap with Clippd without inventing proprietary-equivalent scores.

Build a progressive statistical system that works with different levels of available information.

Score-only golfers should receive useful scoring trends and course histories.

Standard-stat golfers should receive meaningful conventional performance analysis.

Detailed-stat golfers should receive richer distance-, lie-, club-, and situation-specific insights.

Develop personal profiles for:

- Driving accuracy and penalties.
- Approach performance by recorded distance and lie.
- Short-game conversion.
- Putting make rates and expected putts by distance.
- Club carry and total-distance distributions.
- Wedge calibration.
- Distance variability.
- Relevant competitive versus casual comparisons.

Start with transparent descriptive statistics.

Where sufficient compatible data exists, investigate empirical distributions, regularized models, isotonic regression, uncertainty intervals, and appropriately validated personal probability models.

Use out-of-sample validation for predictive models. Do not assume small samples establish stable ability.

Research publicly documented strokes-gained mathematics and legitimately available benchmark data.

Only implement conventional benchmark-based strokes gained when appropriately licensed, calibrated expected-strokes data and sufficient shot information exist.

Otherwise provide clearly labeled personal comparisons and hypothetical scenarios.

Never fabricate tour benchmarks, handicaps, shot quality ratings, or composite skill scores.

## 9. Rebuild Focus into a genuinely intelligent improvement engine

Improve the existing goal-ranking system.

The previously inspected implementation primarily ranked deterioration relative to historical baselines. This misses persistent weaknesses and practical training opportunities.

Develop a transparent prioritization framework incorporating:

- Frequency of relevant situations.
- Observed performance gaps.
- Relationship to scoring.
- Personal historical benchmarks and selected targets.
- Measurement completeness and uncertainty.
- Recent trends.
- Available practice time and facilities.
- Upcoming courses where relevant.
- Whether the skill can realistically be trained.

Avoid treating correlation as causation.

Use direct scoring arithmetic where valid and clearly label hypothetical scenarios.

Do not present arbitrary priority scores as scientifically validated.

Show one useful recommendation first.

For each recommendation, provide:

- What to investigate or improve.
- Why it matters.
- Supporting observations.
- One directly actionable next step.

Allow golfers to dismiss, adjust, or select their own focus.

Retain the Adaptive Scorecard as a distinctive capability.

When additional information could answer a meaningful question, offer to temporarily collect one relevant measurement.

Example: repeated three-putts may justify tracking first-putt distance.

Ask for approval, make recording easy, and allow the measurement to be retired or reactivated without losing historical data.

Do not make the golfer configure a statistical experiment.

## 10. Practice — make it the Hevy of golf

Preserve and improve the existing multi-drill practice architecture, historical snapshots, favorites, session recovery, and previous-result comparisons.

Make starting a relevant session effortless.

The default experience should be:

- Choose available time.
- Choose practice facility if necessary.
- Start a useful session.

Remember preferences to avoid repeating configuration.

Build a real deterministic Practice Compiler instead of only selecting matching predefined drills.

Account for goals, available time, estimated drill duration, available facilities, equipment, skill needs, recency, and previous results.

Produce structured executable routines with appropriate repetitions, explicit success criteria, and sensible time allocations.

Support editing, skipping, batch logging, and immediate repeat sessions.

Add standardized repeatable benchmark protocols for putting, lag putting, chipping, wedges, approaches, and club gapping.

Preserve comparable conditions and historical definitions.

Consider recurring practice plans and upcoming-event preparation, without making scheduling mandatory.

Allow practice-only golfers to benefit immediately without recording any rounds.

## 11. Course Rehearsal — signature V4 innovation

This should become one of Pin's strongest differentiators.

Connect the course database, personal club profiles, historical performance, and practice engine.

A golfer should be able to select an upcoming course and generate a practice session that prepares them for relevant situations.

Example:

A golfer is playing tomorrow and has 30 minutes at the driving range.

Pin uses available course lengths, verified tee information, personal measured club distances, previous course history, and the golfer's selected focus to construct a relevant practice session.

Explore:

- Hypothetical tee-shot and approach scenarios.
- Distance-specific practice targets.
- Relevant wedge distances.
- Variable target sequences.
- Rehearsal based on previous recorded rounds.
- Preparation for difficult holes.
- Course-specific short-game situations where supported.

Clearly distinguish modeled scenarios from actually recorded historical shots.

Do not pretend to know exact future approach distances.

If personal data is unavailable, provide useful course-informed or generic practice with explicit assumptions.

If course geometry or scorecards are incomplete, degrade gracefully.

Allow a rehearsal to start directly from the course page.

Build an original, visually beautiful practice experience that combines course illustrations with immediate training controls.

Make preparation, execution, results, and subsequent round review part of one connected workflow.

Explore Pin Range: structured virtual rounds at ordinary practice facilities using self-reported or imported measurements.

Do not attempt unsupported ball-flight simulation.

## 12. Additional high-value features

Implement selectively after the primary experiences are excellent.

### Course Memory

Make returning to a course increasingly valuable.

Show comparable historical rounds, personal bests, hole-specific scoring tendencies, relevant notes, and previous mistakes.

### The Bag

Provide an exceptional personal club-distance workspace.

Show recorded carry and total distances, medians, variability, percentile ranges, equipment changes, and meaningful gapping.

### Universal Capture

Allow quick capture of round summaries, practice results, swing thoughts, lessons, and equipment notes.

Use deterministic parsing for straightforward inputs.

Always provide editable drafts and explicit confirmation.

### Launch monitor imports

Investigate compatible CSV exports from TrackMan, Garmin, Foresight, and other legitimate systems.

Implement flexible column mapping and a small number of verified format adapters.

Preserve measurement units, provenance, equipment, and session context.

Never fabricate measurements or imply official partnerships.

### Scoring Simulator

Allow golfers to explore simple hypothetical stroke reductions and scoring targets.

Clearly distinguish arithmetic scenarios from validated predictions.

### Test a change

Integrate personal experiments within relevant practice and equipment workflows.

Support predefined outcomes, comparable conditions, appropriate randomization or counterbalancing, and honest uncertainty.

Avoid creating an unnecessarily complicated standalone laboratory.

### Coach-ready reports

Produce beautiful, useful PDF or shareable reports based on actual recorded performance.

Defer full coaching accounts and team administration until synchronization and user demand justify them.

## 13. Google authentication and cross-device continuity

Prepare Pin for optional Google login and synchronization.

Evaluate a secure, local-first architecture using existing Cloudflare infrastructure or another suitable free-tier option.

Google authentication must not become mandatory.

Do not request Gmail access. Use only the identity permissions genuinely required.

The desired experience is recording on a phone and reviewing the same data on a desktop.

Support, where securely feasible:

- Continue with Google.
- Migration of existing anonymous local records.
- Offline changes and subsequent synchronization.
- Stable record identifiers.
- Conflict resolution.
- Deletion propagation.
- Private backups.
- Account export and deletion.
- Secure per-user authorization.
- Clear synchronization and failure states.

Never store credentials insecurely or expose privileged backend secrets.

Validate identity tokens server-side and enforce ownership for every data operation.

Estimate free-tier limits and realistic operating costs.

Do not enable billing or create paid infrastructure.

If credentials, configuration, security validation, or cost constraints prevent release, document the architecture and retain working local-only functionality.

Do not delay the rest of V4 unnecessarily.

## 14. Simplify and secure AI

Audit the existing V3 Intelligence provider architecture.

The previously inspected code included browser-stored user API keys and direct browser requests to multiple providers.

Treat credential security as a release requirement.

Do not ship unsafe browser API-key storage or unsupported provider integrations.

Verify official provider documentation, current model availability, supported authentication, data-retention terms, quotas, and costs.

Prefer:

- Deterministic local calculations.
- Chrome on-device models when genuinely supported.
- Explicitly authorized, bounded AI tasks.
- Structured outputs and rigorous validation.
- Polished ChatGPT handoff when direct integration is unavailable.

Investigate official Sign in with ChatGPT eligibility for user-funded model usage, but do not assume a public hosted PWA qualifies.

ChatGPT subscriptions and ordinary API credits are not interchangeable.

Never use unofficial endpoints, session cookies, exposed developer API keys, or unsupported authentication workarounds.

Do not build a conversation-heavy chatbot.

Use AI only when it meaningfully improves:

- Performance explanations.
- Natural-language capture.
- Journal search.
- Course preparation summaries.
- Practice summaries.
- Coach reports.

The local statistical engine owns mathematical truth.

Minimize calls and context size. Never silently trigger paid fallback or cross-provider sharing.

Require appropriate user consent before sharing personal data.

Make the entire core experience useful without AI, connectivity, or authentication.

Disable prohibited analytical assistance during tournament recording.

## 15. Extraordinary visualizations — non-negotiable

Pin's graphs and visualizations must be genuinely breathtaking.

Do not introduce more generic chart types merely to increase feature count.

Refine V3's existing visualization architecture and integrate the best work into actual golfer workflows.

Develop a distinctive visual language across:

- Performance Explorer.
- Round Signature.
- Living Scorecard.
- Distance Atlas.
- Course Atlas.
- Course Memory.
- Miss Compass.
- Putting Profile.
- Wedge Matrix.
- Practice-to-Course.
- Personal Improvement Map.
- Season Terrain.
- Golf Year and Passport.

Choose the most useful and original visualizations.

I would rather have six extraordinary, meaningful visualizations than sixty mediocre ones.

Explore genuinely creative visual encoding:

- Course geometry layered with recorded personal performance.
- Data-driven contour artwork.
- Interactive club-distance distributions.
- Linked course and performance views.
- Personal probability curves.
- Round-to-round transformations.
- Interactive scoring timelines.
- Beautiful round receipts and personal artifacts.
- Animated comparisons that reveal actual differences.
- Artistic course collections.

Make charts responsive, tactile, precise, and rewarding to explore.

Implement direct touch and mouse scrubbing, crosshairs, numerical transitions, range changes, comparisons, annotations, and drill-down into actual supporting records.

Use custom SVG, Canvas, D3, lightweight motion techniques, and other appropriate free technologies.

Do not allow generic chart libraries to dictate the creative direction.

All visualizations must remain mathematically honest, accessible, performant, and useful with sparse data.

Never invent shot coordinates, distributions, missing measurements, trends, or benchmarks.

Clearly label observed data, model estimates, and hypothetical scenarios.

Provide conventional numerical summaries alongside artistic representations.

## 16. Visual direction and mandatory references

Continue applying:

- Taste Skill: https://github.com/Leonxlnx/taste-skill
- Emil Kowalski Design Engineering and animation skills: https://github.com/emilkowalski/skills
- Uizze: https://uizze.com
- Vercel Web Design Guidelines: https://github.com/vercel-labs/agent-skills

Read and actively apply relevant skill files.

### Product craftsmanship

Study Apple, Dusk Bot, Grok Bot, Linear, Raycast, Robinhood, Hevy, Strava, Flighty, Bevel, Oura, WHOOP, Copilot Money, Things 3, and Apple Health, Fitness, Stocks, Weather, and Maps.

### Artistic and interaction references

- https://dusk.bot
- https://x.ai/bot
- https://inspora.design
- https://scrolltide.co
- https://transitions.dev
- https://horizonx.so
- https://rareui.com
- https://emilkowal.ski
- https://lusion.co
- https://basement.studio
- https://activetheory.net
- https://poolsuite.net
- https://godly.website
- https://www.awwwards.com
- https://land-book.com
- https://refero.design

### Data artistry

- https://www.visualcinnamon.com/
- https://www.federicafragapane.com/
- https://giorgialupi.com/
- https://pudding.cool/
- https://observablehq.com/
- https://d3js.org/
- https://flowingdata.com/
- https://informationisbeautiful.net/
- https://www.tradingview.com/

Use freely accessible references and resources.

Borrow techniques, not complete designs or proprietary assets.

Maintain Pin's distinctive identity while improving weak visual areas.

Avoid generic AI-slop aesthetics, repetitive cards, unnecessary containers, excessive glass effects, meaningless gradients, weak typography, misalignment, and boring compositions.

Minimalism does not mean mediocrity.

## 17. Four different experiences

Maintain independently optimized:

1. Desktop landing page.
2. Mobile landing page.
3. Desktop application.
4. Mobile application.

They share a design system and identity, not identical compositions.

Desktop should feel like a sophisticated golf performance workstation.

Mobile should feel like a native, effortless golf companion optimized for outdoor use, one-handed recording, touch exploration, and practice.

Landing pages should be exceptionally artistic and demonstrate the actual product.

Use real course illustrations, original data visualizations, and interactive product experiences.

Explore a compelling visual narrative connecting course preparation, recording, Round Signature, performance insights, and personalized practice.

Do not rebuild the landing pages unnecessarily if the existing work is excellent. Refine weak areas.

Design first-time, returning, desktop, mobile, and installed-PWA onboarding appropriately.

Make the app useful before asking users to configure anything.

Preserve fast startup and excellent loading, empty, offline, error, completion, and update states.

Never introduce artificial loading delays.

Use meaningful scroll choreography, shared-element transitions, tactile feedback, chart morphing, and original visual effects.

Everyday interactions should remain immediate.

Respect accessibility, reduced motion, battery life, and mobile performance.

## 18. Retention and organic growth

Make golfers return because Pin is useful, not because it manipulates them.

Create natural reasons to reopen:

- Prepare for an upcoming course.
- Resume or repeat a practice.
- Review personal progress.
- Investigate a meaningful weakness.
- Compare recent and historical performance.
- Calibrate clubs.
- Revisit course memories.
- Review an upcoming personal goal.

After a round, provide an excellent personal summary, Round Signature, and one optional useful next action.

Explore shareable Round Receipts and Course Passport artifacts generated from actual data.

Make sharing privacy-aware and customizable.

Do not add artificial streak pressure, virtual currencies, social feeds, or notification spam.

Pin should become more valuable with every recorded activity.

## 19. Parallel-agent execution

Act as the lead product owner and integration engineer.

Audit existing work first and divide genuinely independent workstreams.

Recommended ownership:

**A — Courses and geographic engineering**

Dataset research, licensing, catalog expansion, verified scorecards, offline course packs, mapped-hole rendering, course history.

**B — Recording and product simplicity**

Pocket Mode, standard recording, optional detailed shots, aggregate entry, navigation, repeat workflows, friction reduction.

**C — Performance intelligence**

Statistical engine, personal profiles, Focus ranking, adaptive tracking, evidence integrity, mathematical validation.

**D — Practice and Course Rehearsal**

Practice Compiler, benchmark protocols, personalized sessions, course-aware preparation.

**E — Creative visualization and experience**

Original graphs, course illustrations, Round Signature, motion, mobile/desktop interactions, visual refinement.

**F — Infrastructure and security**

Optional authentication and sync feasibility, AI provider security, data ownership, offline persistence, migrations.

**G — Independent product and QA reviewer**

Competitive critique, usability, actual rendered design review, mathematical correctness, accessibility, regression testing.

These are ownership areas, not a requirement to spawn seven agents.

Combine responsibilities when efficient.

Establish shared data contracts, design tokens, migration decisions, component boundaries, and file ownership before parallel implementation.

Reuse existing components and research.

The lead must perform final integration and cohesive product review.

## 20. Release priorities

### P0 — Release blockers

- Reliable recording and data preservation.
- Broader, useful course search and scorecard coverage.
- Effortless Quick and Standard recording.
- Aggregate round capture.
- Reliable practice sessions.
- Correct analytics and historical comparisons.
- Simplified navigation.
- AI security fixes.
- Mobile and desktop usability.
- Offline operation.

### P1 — Signature differentiators

- Course Atlas.
- Course Rehearsal.
- Improved Focus Engine.
- Intelligent Practice Compiler.
- Adaptive Scorecard.
- Exceptional interactive visualizations.
- Course Memory.
- Personal club profiles.
- Optional synchronization where securely achievable.

### P2 — Additional depth

- Optional detailed shot capture.
- Advanced personal probability models.
- Launch monitor imports.
- Standardized benchmarks.
- Scoring Simulator.
- Course Passport and Round Receipts.
- Coach-ready reports.
- Universal Capture enhancements.

P2 features may be implemented in parallel but must not compromise P0 or P1 quality.

Defer unreliable, expensive, or superficial implementations.

Do not add full social networking, native hardware integrations, automatic shot detection, or unsupported professional benchmarking.

## 21. Mandatory testing and final review

Passing automated tests is not enough.

Use Vitest, Playwright, mathematical fixtures, actual browser screenshots, interaction recordings, and independent visual review.

Test:

- New and returning golfers.
- Course search and verified tee selection.
- Unmapped and unknown courses.
- Nine-hole, eighteen-hole, partial, and aggregate rounds.
- One-tap recording, editing, undo, interruption, and recovery.
- Detailed shot edits and reconciliation.
- Custom and adaptive scorecards.
- Practice generation and repeat sessions.
- Course Rehearsal with complete, sparse, and missing data.
- Statistical definitions and uncertainty.
- Existing record migrations.
- Offline course packs.
- Backups and restoration.
- Authentication and synchronization if implemented.
- AI consent and credential security.
- Tournament restrictions.
- Empty, sparse, normal, and extensive histories.
- Mobile browser and installed-PWA behavior.
- Desktop keyboard workflows.
- Light and dark appearance.
- Representative phone, tablet, and desktop dimensions.

Measure actual workflow completion times and unnecessary actions.

Perform independent product, mathematical, visual, animation, accessibility, security, performance, and anti-AI-slop reviews.

Inspect real rendered output. Do not accept passing tests as proof of excellent UX.

Replace mediocre implementations.

Document physical-device tests and real-golfer validation that remain outstanding.

Do not claim unverified coverage, model accuracy, user adoption, or deployment success.

## 22. Delivery

Deliver:

- Complete integrated V4 application.
- Verified production build.
- Updated documentation.
- Course-data coverage and licensing report.
- Statistical definitions and validation results.
- Security and cost assessment.
- Migration and data-integrity verification.
- Before/after screenshots and interaction recordings.
- Actual test results.
- Remaining limitations.
- Clean commits or PR.
- Preview deployment URL.

Verify the preview before production deployment.

Deploy to the existing Cloudflare Pages project only after release checks pass and deployment is authorized.

Maintain a rollback path.

## Final directive

Make Pin the product golfers actually want to use.

Do not simply copy Clippd. Learn from its analytical sophistication and close meaningful gaps while preserving our advantages.

Make recording easier than conventional golf apps.

Make practice more personal and actionable.

Make course preparation genuinely useful.

Make the statistical engine intelligent and trustworthy.

Make the visualizations so extraordinary that golfers want to share their own data.

Be creative beyond conventional golf applications. Explore mathematics, cartography, procedural art, simulation, creative coding, interaction design, and personal performance modeling.

Keep all that complexity underneath a remarkably simple experience.

I want the craftsmanship of Apple, the analytical ambition of Clippd, the repeat usability of Hevy, the storytelling of Flighty, the graph interactions of Robinhood, and the artistic ambition of an exceptional independent design studio.

Build something golfers would use even if they already have access to competing applications.

Preserve V3's strengths. Remove unnecessary complexity. Build meaningful differentiation. Critique your own work. Refine until the product is genuinely ready for golfers.

Do not spend additional money.

Make Pin exceptional.