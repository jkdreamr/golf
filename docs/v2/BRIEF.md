# Pin V2 — Complete product rescue

Repository: https://github.com/jkdreamr/golf

Current deployment: https://pin-golf.pages.dev/#home

The current product is not good enough. This is not just a UI problem. The entire application, product architecture, workflows, usability, visual identity, mobile experience, desktop experience, and landing page need substantial improvement.

Do NOT perform another superficial redesign or CSS refresh.

Act as a world-class founding product engineer, creative director, product designer, design engineer, and engineering lead. Take complete ownership of turning Pin into an exceptional consumer application.

Preserve reliable existing functionality and user data, but feel free to fundamentally rethink or replace deficient components, workflows, and architecture.

Be creative, clever, artistic, opinionated, and extremely critical of your own work.

## 1. Audit the existing product

Before implementing anything, open the deployed product and run the repository locally.

Personally exercise every major workflow on mobile and desktop, including first launch, onboarding, round recording, practice, statistics, journal, course management, imports, exports, installation, offline operation, and settings.

Capture actual screenshots and interaction recordings.

Identify problems with functionality, product architecture, discoverability, visual design, interaction quality, unnecessary steps, incomplete features, and overall usability.

Known issues to investigate:

- Round setup exposes too many optional course fields.
- First-time users encounter a largely empty Game screen.
- Unknown-par score entry is cumbersome.
- Live recording insufficiently adapts to custom stat templates.
- Practice routines currently operate primarily on their first drill.
- Practice resumption depends on the current routine instead of a historical session snapshot.
- Important analytics are buried in secondary dialogs.
- Performance filtering and comparisons are limited.
- Spreadsheet imports focus on hole-level rather than aggregate round-level records.
- Multiple generations of CSS overrides have accumulated.
- Mobile and desktop lack sufficiently distinct, purpose-built experiences.
- Passing existing automated tests has not translated into a genuinely good product.

Independently discover additional problems. Do not assume the existing feature set, architecture, or design decisions are correct.

Create a prioritized audit and immediately proceed into implementation.

## 2. Mandatory design skills and research

Retrieve, read, and actively apply these skills before implementation and during final reviews:

- Taste Skill: https://github.com/Leonxlnx/taste-skill
- Emil Kowalski Design Engineering, animation, and animation-review skills: https://github.com/emilkowalski/skills
- Uizze UI design, reference research, and anti-UI-slop skills: https://uizze.com
- https://github.com/uizze/uizze
- Vercel Web Design Guidelines: https://github.com/vercel-labs/agent-skills

If Devin cannot install skills natively, read their SKILL.md files and supporting references. Verify current official locations. Inspect third-party scripts before executing them. Use free resources only.

### Primary product references

Study the actual applications, websites, landing pages, mobile layouts, desktop layouts, onboarding flows, loading screens, gestures, navigation, and transitions wherever accessible.

- Dusk Bot — https://dusk.bot
- Grok Bot — https://x.ai/bot
- Grok Bot design case study — https://x.ai/news/designing-grok-bot
- Apple — https://www.apple.com
- Apple AirPods Pro — https://www.apple.com/airpods-pro/
- Apple Human Interface Guidelines — https://developer.apple.com/design/human-interface-guidelines/
- Linear — https://linear.app
- Raycast — https://www.raycast.com
- Flighty — https://flighty.com
- Robinhood — https://robinhood.com
- Strava — https://www.strava.com
- Hevy — https://www.hevyapp.com
- Bevel — https://www.bevel.health
- Copilot Money — https://copilot.money
- Oura — https://ouraring.com
- WHOOP — https://www.whoop.com
- Things 3 — https://culturedcode.com/things/
- CleanShot X — https://cleanshot.com

Also study Apple Health, Fitness, Stocks, Weather, Numbers, Nike Run Club, Spotify, Arc, Strong, and The Masters app.

### Creative and artistic references

- https://inspora.design
- https://scrolltide.co
- https://transitions.dev
- https://horizonx.so
- https://rareui.com
- https://emilkowal.ski
- https://poolsuite.net
- https://lusion.co
- https://basement.studio
- https://activetheory.net
- https://nothing.tech
- https://godly.website
- https://www.awwwards.com
- https://land-book.com
- https://refero.design
- https://mobbin.com

Study freely accessible examples of exceptional landing pages, product storytelling, loading animations, interactive typography, scroll effects, shared-element transitions, and modern application design.

### Golf-specific research

Study BirdieNote, Accel Golf, Golf Tournament Stats, Divot, Shot Pattern, TheGrint, Arccos, 18Birdies, and relevant golfer discussions.

Understand how golfers actually record statistics, practice, review performance, and maintain personal spreadsheets. Identify unnecessary friction and opportunities to improve existing workflows.

Do not merely collect references or mention them in documentation. Extract specific techniques and apply them.

Borrow principles, not complete designs or proprietary assets.

## 3. Product vision

Pin is a personal golf performance instrument.

Play → Record → Understand → Practice → Improve.

It replaces personal spreadsheets, paper stat sheets, practice notebooks, and fragmented golf tracking tools.

Combine:

- Robinhood's interactive analytics.
- Apple's clarity and craftsmanship.
- Hevy's logging and repeat usage.
- Strava's activity analysis.
- Flighty's beautiful personal history.
- Dusk Bot's character and workspace design.
- Grok Bot's thoughtful product architecture.
- Linear's responsiveness.
- Bevel's athletic sophistication.

Pin should be effortless while playing, satisfying while practicing, beautiful while reviewing, and powerful while analyzing.

The application should become more useful and easier to operate as the golfer accumulates history.

Build one coherent product, not disconnected feature pages.

## 4. Original creative direction

Develop a recognizable artistic identity specifically for Pin.

Explore golf course contours, topographic lines, ball trajectories, scorecard geometry, target patterns, and the structure of 18 holes as possible visual motifs.

Find one strong visual language that can carry across branding, icons, landing pages, loading states, data visualizations, scorecards, completion experiences, and shareable graphics.

These are starting points. Develop a stronger original concept if appropriate.

Start with the existing monochromatic ultramarine palette:

- Light: #F8F8F5 background, #121316 foreground, #2948F5 accent.
- Dark: #121316 background, #F8F8F5 foreground, #889BFF accent.

You have permission to improve or replace the palette if a substantially stronger visual direction emerges.

Use exceptional typography, tabular numerals, refined icons, deliberate composition, sophisticated visualizations, and precise alignment.

Minimalism does NOT mean empty, boring, flat, or underdesigned.

Avoid generic SaaS dashboards, excessive rounded cards, repetitive bento grids, meaningless gradients, gratuitous glassmorphism, decorative badges, generic illustrations, excessive copy, awkward spacing, and recognizable AI-slop patterns.

Explore two or three distinct visual directions for representative screens, select the strongest, and establish one coherent design system.

Consolidate existing CSS rather than adding another layer of conflicting overrides.

## 5. Four distinct product experiences

This is critical.

Do NOT create one website and simply resize it for different screen widths.

Design four deliberately different experiences that share one brand, design system, data model, and application logic.

### A. Desktop landing page

Create an artistic, immersive, exceptionally composed product introduction.

Take inspiration from Apple, Dusk Bot, Grok Bot, Raycast, Linear, Lusion, and Basement Studio.

Use actual interactive product demonstrations, beautiful typography, sophisticated scroll choreography, meaningful transitions, and carefully composed layouts.

Take advantage of desktop screen space, hover, pointer interactions, and larger product demonstrations.

Make it memorable enough to feature in an indie product launch on X.

### B. Mobile landing page

Design this independently from the desktop composition.

Do not simply stack desktop sections vertically.

Use a concise hero, touch-first demonstrations, mobile-specific typography and spacing, lightweight motion, and clear actions within comfortable thumb reach.

Communicate the product's purpose immediately. Show the mobile application's most compelling experiences early.

Prioritize fast loading, easy scrolling, and frictionless access to the app.

No desktop-sized mockups squeezed onto a mobile screen.

### C. Desktop application

Create a genuine personal golf performance workstation.

Take inspiration from Dusk Bot, Grok Bot, Linear, Apple Numbers, Robinhood, and professional analytical software.

Explore a refined sidebar, analytical canvas, contextual detail panels, keyboard shortcuts, searchable history, efficient tables, and expanded charts.

Desktop users should be able to import spreadsheets, compare courses, configure templates, inspect detailed statistics, and analyze their game efficiently.

Use screen space intelligently without overcrowding it.

Do not stretch the mobile application across a wide monitor.

### D. Mobile application

Make the mobile PWA feel like an exceptionally crafted native application.

Use intuitive navigation, comfortable thumb reach, native-feeling sheets, appropriate gestures, safe-area handling, responsive touch feedback, and focused full-screen recording experiences.

Prioritize on-course recording, practice, quick review, and session recovery.

No tiny controls, desktop-style forms, awkward horizontal scrolling, or unnecessary dialogs.

Support mobile browser mode and installed standalone PWA mode appropriately.

The installed application should launch into the actual product, not the marketing website.

Tablet layouts should be deliberately adapted rather than treated as oversized phones.

## 6. Onboarding, launch, and loading

Design distinct onboarding experiences for desktop, mobile browser, and installed PWA usage.

Do not make every user follow the same sequence.

### First-time mobile users

Prioritize immediate action.

Allow users to record their first round, start a practice drill, or explore the demo without registration or a lengthy questionnaire.

Introduce configuration progressively as needed.

Explain installation contextually, not through intrusive mandatory prompts.

### First-time desktop users

Make historical spreadsheet migration, product exploration, and detailed configuration convenient.

Offer an excellent interactive demo and a clear path to importing existing golf records.

Do not force desktop users into a mobile-style onboarding sequence.

### Returning users

Skip onboarding completely.

Restore the previous useful state where appropriate.

Make unfinished rounds and practice sessions immediately discoverable.

Remember locally stored preferences, recent courses, favorite routines, filters, and relevant context.

### Launch and loading states

Design beautiful, deliberate startup, initialization, loading, saving, importing, updating, offline, empty, success, and error states.

Study Apple's launching, loading, motion, and progress-indicator guidelines.

Explore a distinctive branded initialization animation based on Pin's visual identity.

However:

- Never introduce artificial loading delays.
- Never force users to watch an animation when the app is ready.
- Render useful content as quickly as possible.
- Use layout-matched skeletons only for genuine loading.
- Show actual progress when measurable.
- Avoid full-screen spinners for routine local operations.
- Prevent white flashes, incorrect theme flashes, and layout shifts.
- Preserve input and allow appropriate recovery.
- Handle browser back/forward and deep links correctly.

Make transitions between the marketing site, demo, onboarding, and actual application cohesive.

Understand PWA platform limitations. Do not pretend the web can control every native splash-screen behavior.

## 7. Rebuild the information architecture

Organize around golfers' actual activities.

Proposed destinations:

- Home: personalized overview, recent activity, current focus, and quick actions.
- Game: analytics, goals, comparisons, and course performance.
- Practice: routines, drills, personal records, and training history.
- Journal: unified chronological history.
- Universal Record action.

You may refine this architecture if a better solution emerges.

Consider a compact persistent active-session control inspired by Spotify's mini-player so interrupted rounds or practice sessions remain accessible.

Avoid modal overload, unnecessary navigation, duplicated features, and hidden essential functionality.

Preserve relevant navigation state, filters, and scroll context.

Connect the entire experience. A golfer should be able to notice a performance pattern, inspect its supporting rounds, choose a related practice routine, and later review their progress.

## 8. Home experience

Replace the barren initial experience.

First-time users should immediately understand what Pin does and have useful actions:

- Record a round.
- Start a practice test.
- Import existing statistics.
- Explore a complete interactive demo.

Returning users should see meaningful personal information, recent performance, active sessions, favorite routines, and recorded observations.

Practice-only users should still have a useful experience without needing round history.

Use progressive disclosure, not overwhelming dashboards.

Never fabricate statistics to fill empty space.

Keep sample/demo data completely isolated from real records.

## 9. Round recording and course management

Radically simplify the recording workflow.

Support recent and saved courses, remembered preferences, tees, pars, quick-start rounds, 9-hole and 18-hole rounds, partial rounds, front/back nine, appropriate starting holes, and live or post-round entry.

Do not require users to enter an entire course card before playing.

Allow unknown pars and yardages. Never invent them.

Provide fast direct numeric score selection even without par information. Support unusual scores, more than four putts, penalties, and corrections.

Adapt the interface to the selected custom stat template rather than forcing a fixed set of fields.

Use large, sunlight-readable, one-handed controls with immediate feedback.

Provide autosave, undo, editing, intuitive hole navigation, reliable interruption recovery, and clearly distinguish recorded and unrecorded holes.

Target:

- First basic round setup: under 20 seconds.
- Returning saved-course setup: approximately 1–3 actions.
- Essential hole recording: approximately 5–10 seconds.

Measure actual workflows rather than simply claiming these targets.

Preserve and improve post-round spreadsheet entry with bulk paste, keyboard navigation, efficient editing, and a genuinely usable mobile alternative.

Provide tournament recording mode without inappropriate analytical assistance. Do not claim universal competition approval.

## 10. Living Scorecard and Round Signature

Make the scorecard one of Pin's defining experiences.

Support familiar golf notation, metric switching, interactive holes, contextual details, editing, custom statistics, front/back-nine summaries, and partial rounds.

Design a mobile-specific scorecard that remains legible and easy to navigate.

On desktop, provide richer analysis and comparison capabilities.

Explore a distinctive Round Signature: an artistic visualization derived from actual recorded hole outcomes.

Potential concepts include radial fingerprints, scoring ribbons, or abstract geometric representations.

Create a beautiful, brief completion transition where the scorecard transforms into the round summary.

This should be an original, memorable experience that could also produce shareable graphics.

Do not sacrifice clarity or fabricate information for visual effect.

## 11. Game and Performance Explorer

Rebuild analytics into a truly exceptional experience inspired by Robinhood, Apple Health, Bevel, Copilot Money, and professional sports telemetry.

Implement beautiful interactive charts with direct touch and mouse scrubbing, responsive crosshairs, contextual values, smooth range transitions, goals, moving averages, comparisons, and meaningful drill-downs.

Support relevant course, tee, date, round-type, round-length, and metric filters.

Connect individual chart points to the original records.

Do not bury important analytics inside generic dialogs.

Use appropriate visualization types for:

- Scoring progression.
- Fairways, GIR, scrambling, putts, and penalties.
- Hole-by-hole scoring patterns.
- Same-course tendencies.
- Putting performance by distance.
- Directional approach misses.
- Club distance distributions.
- Wedge matrices.
- Practice consistency.
- Custom statistics.
- Relevant before/after comparisons.

Every visualization should answer a meaningful question.

Show sample sizes, units, denominators, completeness, and comparison periods appropriately.

Generate deterministic observations from actual data, such as "12 of your last 20 recorded approach misses finished short."

Allow users to inspect the evidence and establish a related practice focus.

Never fabricate strokes gained, official handicaps, benchmarks, spatial shot dispersion, unsupported measurements, or causal conclusions.

Handle empty, sparse, and extensive datasets beautifully.

## 12. Practice Studio

Rebuild practice into a genuine training product, not a collection of forms.

Think Hevy for golf.

Support favorite and recent routines, repeat sessions, multi-drill routines, customizable sets and targets, previous comparable results, personal records, fast recording, batch entry, undo, editing, autosave, and session recovery.

Fix the first-drill-only limitation.

Store immutable session-specific routine snapshots so later changes do not corrupt historical or interrupted sessions.

Ship excellent implementations of:

- Putting ladder.
- Lag putting.
- Chipping/up-and-down challenge.
- Wedge distance calibration.
- Randomized approach challenge.
- Club gapping.

Research proper practice protocols and define what each drill actually measures.

Design each drill independently around its purpose.

Putting should have immediate made/missed controls and clear progression.

Wedge calibration should use meaningful club and swing-length organization.

Club gapping should distinguish carry and total distance.

Approach challenges should have configurable targets and explicit success criteria.

Pin records measurements supplied by golfers; it does not pretend to measure ball flight.

Make completion satisfying and produce useful summaries, comparisons, and a clear path to repeating the routine.

## 13. Journal and connected personal history

Build a beautiful unified timeline inspired by Strava, Flighty, Day One, and Grok Bot.

Connect rounds, practice sessions, lessons, equipment changes, swing thoughts, goals, and personal notes.

Support search, filters, meaningful summaries, personal bests, same-course comparisons, and direct access to original records.

Allow annotations on relevant performance timelines.

Where genuinely comparable measurements exist, connect practice performance with on-course results.

Distinguish observations from causal claims.

The application should remember useful preferences and accumulated history through local deterministic logic, not paid AI.

## 14. Spreadsheet migration and data ownership

Support both aggregate round-level historical records and individual hole-level records.

Implement flexible CSV/XLSX imports with column mapping, previews, validation, custom fields, units, duplicate handling, cancellation, and transactional processing.

Never invent individual hole scores from aggregate data.

Support efficient desktop spreadsheet editing and paste.

Provide CSV/XLSX exports, complete versioned JSON backups, reliable restoration, and beautifully designed printable golf stat sheets.

Paper scanning remains optional and must not delay the core redesign.

Make data transfer between devices straightforward while clearly communicating that automatic cross-device synchronization is not available.

## 15. Landing page and artistic storytelling

After establishing the application design, create an original marketing experience using actual finished product components.

Explore creative storytelling such as:

- An interactive scorecard transforming into a performance visualization.
- Golf course contours resolving into the actual application.
- One round becoming analytics, a practice focus, and measurable progress.
- A seamless sequence connecting mobile capture with desktop analysis.
- Interactive product previews that visitors can manipulate directly.

Choose the strongest creative concept rather than implementing every idea.

Make the hero immediately understandable and visually remarkable.

Design excellent scroll interactions, transitions, section composition, product reveals, click feedback, and typography.

Avoid generic hero-plus-feature-grid templates, repetitive marketing sections, fake testimonials, unsupported claims, and excessive copy.

Provide clear launch, demo, installation, and free printable-sheet actions.

Ensure desktop and mobile landing pages have their own intentional compositions and interactions.

## 16. Motion and microinteractions

Apply Emil's design engineering principles throughout the product.

Be ambitious with motion and creative engineering:

- Tactile click and touch feedback.
- Shared-element transitions.
- Interactive chart morphing and scrubbing.
- SVG path transformations.
- Contextual control reveals.
- Smooth directional navigation.
- Natural sheets and gestures.
- Fluid drag-and-drop.
- Beautiful scorecard transformations.
- Practice completion moments.
- Scroll-linked landing-page storytelling.
- Subtle branded initialization.
- Carefully designed empty and error states.

Use CSS, SVG, Canvas, Motion, or other lightweight free tools where appropriate.

Consider lightweight 3D only if it substantially improves the marketing experience and has a performant fallback.

Keep routine recording interactions immediate. Reserve expressive cinematic motion for meaningful, infrequent moments.

Use consistent easing, duration, interruption behavior, and reduced-motion support.

No scroll hijacking, gratuitous parallax, animation jank, unnecessary waiting, or heavy rendering inside everyday application workflows.

Every gesture needs an understandable alternative.

## 17. Engineering, correctness, and cost

Maintain the local-first React/TypeScript/Vite PWA architecture unless a clearly superior zero-cost alternative is justified.

Preserve reliable existing logic, IndexedDB records, offline operation, and backups.

Improve architecture wherever necessary.

Ensure:

- Safe schema migrations.
- Existing data compatibility.
- Stable identifiers.
- Immutable historical snapshots.
- Reliable persistence and autosave.
- Transactional imports.
- Safe backup restoration.
- Correct service-worker updates.
- Graceful storage and operation failures.
- Responsive performance with realistic datasets.

Research and independently verify statistical definitions, missing versus zero values, eligible opportunities, weighted percentages, partial rounds, compatible round lengths, and meaningful course comparisons.

Do not assume existing tests prove complete correctness.

Incorrect analytics, silent data loss, broken recording, and migration defects are release blockers.

Maintain $0 additional software and infrastructure costs.

No paid APIs, AI inference, backend services, subscriptions, paid assets, authentication infrastructure, or billing.

Keep personal data and processing local.

Exclude GPS rangefinding, automatic shot detection, AI coaching, social networks, official handicap integrations, and unrelated feature creep.

## 18. Parallel agents and coordination

Act as the lead product owner, creative director, and integration engineer.

Use parallel Devin agents where genuinely beneficial. Avoid redundant research, conflicting changes, unnecessary coordination, and wasteful credit consumption.

Before delegation, establish:

- Product audit and priorities.
- Shared information architecture.
- Creative direction.
- Design system and motion language.
- Domain model and migration decisions.
- Component and route contracts.
- File ownership.
- Acceptance criteria.

Recommended workstreams:

**Agent A — Application architecture and design system**

Own shared components, navigation, Home, onboarding, startup/loading, mobile and desktop application shells, accessibility, and motion foundations.

**Agent B — Play experience**

Own courses, round setup, recording, templates, spreadsheet entry, Living Scorecard, and round completion.

**Agent C — Analytics and history**

Own statistics, interactive charts, Game, Journal, comparisons, and connected performance history.

**Agent D — Practice Studio**

Own routine architecture, session snapshots, drill-specific interfaces, recording, progression, and personal records.

Coordinate domain and persistence changes through the lead.

Use isolated branches or explicit file ownership.

After the core application is coherent, assign dedicated creative work for the desktop and mobile landing pages using finished application components.

Use an independent product/design QA agent to challenge the integrated result.

The lead must perform a complete final integration and creative consistency pass.

Use fewer agents if more efficient.

The finished product must feel designed by one exceptionally talented team.

## 19. Mandatory testing and refinement

Passing automated tests is not enough.

Use Vitest and Playwright to validate complete user journeys, statistical correctness, migrations, storage, backups, offline functionality, and interactions.

Use actual browser screenshots and interaction recordings to inspect the product.

Test representative widths from 320px through 1920px, including phones, tablets, and desktop displays.

Test light and dark modes, fresh installs, empty histories, populated histories, active sessions, long histories, offline operation, invalid inputs, and errors.

Test mobile browser and installed PWA behavior separately where possible.

Validate:

- First-time and returning-user onboarding.
- Fast saved-course and unknown-course setup.
- Complete round recording, interruption, resumption, and editing.
- Custom templates throughout the workflow.
- Multi-drill practice and routine snapshots.
- Historical imports and exports.
- Statistical correctness.
- Chart interaction and filtering.
- Existing data survival after updates.
- Backup restoration.
- Browser navigation and deep links.
- Mobile keyboard, safe-area, scrolling, and touch behavior.
- Desktop keyboard workflows.
- All visible controls.

Perform substantive review passes:

1. Product architecture and functionality.
2. Mobile and desktop UX.
3. Creative direction and visual hierarchy.
4. Landing pages, onboarding, and loading.
5. Motion, gestures, and microinteractions.
6. Anti-AI-slop, accessibility, and performance.
7. Final independent integrated regression review.

Reapply Taste Skill, Uizze, Emil Design Engineering, and Vercel Web Design Guidelines.

Inspect the actual rendered output rather than relying on code or automated screenshots alone.

Fix problems instead of merely documenting them.

Do not claim physical-device compatibility based solely on browser emulation. Document tests that require actual hardware.

## 20. Delivery and release

Work in the existing repository and inspect its actual default branch and deployment setup.

Use clean commits and appropriate branches. Do not force-push or overwrite unrelated work.

Deliver:

- Complete redesigned application.
- Distinct desktop and mobile experiences.
- Distinct desktop and mobile landing pages.
- Polished onboarding and startup experiences.
- Working interactive demo.
- Verified production build.
- Updated documentation and statistical definitions.
- Before/after screenshots and interaction recordings.
- Actual test results and measured workflow improvements.
- Verified migration and data-integrity results.
- Remaining limitations.
- Commit or PR and preview deployment URL.

Verify the preview before production deployment.

Deploy to the existing free Cloudflare Pages project only after critical release checks pass and deployment is authorized.

Preserve existing user records and a rollback path.

Do not claim unverified test results or deployment success.

## Final directive

Do not optimize for the number of features implemented, tests passed, or screenshots produced.

Optimize for how exceptional the actual product feels.

Be artistic with the visual identity and landing pages. Be clever with product architecture. Be meticulous with engineering. Be creative with interactions. Be ruthless about unnecessary complexity.

Do not make everything plain in the name of minimalism.

Do not make everything animated in the name of creativity.

Every screen, state, transition, click, touch, and workflow should feel deliberately crafted.

I want the product quality of Apple, the analytics of Robinhood, the everyday usability of Hevy, the personal history of Strava and Flighty, the contemporary craftsmanship of Dusk Bot and Grok Bot, and the artistic ambition of an exceptional independent design studio.

Make the landing page something people want to share.

Make the application something golfers want to keep.

Take ownership. Audit, rethink, design, implement, integrate, test, critique, refine, and ship.

Do not spend additional money.

Make Pin exceptional.