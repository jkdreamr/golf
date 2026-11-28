# Pin Stack

Open `index.html` directly to try the prototype. The HTML, CSS and JavaScript use no build step, runtime dependencies or network assets. Start a round to create a local scorecard. The stack icon opens the scorecard, showing an independent 18-hole example when nothing has been recorded. Juniper Ridge and the sample scores are fictional.

Drag up or down on the hole card to change strokes. Swipe up from the card's bottom grip to save; the compact **Save** button does the same thing. Tap or keyboard controls cover each gesture, and the interface honors system appearance and reduced-motion preferences. Data stays in this prototype's browser storage, separate from Pin's production database.

- [Reference board](reference-board.jpg) and [source credits](refs/sources.json)
- [References vs. concept](comparison-board.jpg)
- [Interaction frame strip](motion-strip.jpg)
- [WebKit captures](shots/) at 390 × 844 and 1440 × 900 in light and dark

## Design review

DailyMe's one dominant read and pill-shaped action set the hierarchy. Holeswing suggested keeping golf entry on one surface. Strava provided the course-visual cue and Nike Run Club showed how a single oversized number can carry a live activity. Score types have their own surfaces and text labels.

The card is the interaction, not a container for independent widgets. The one-time gesture peek doesn't change the score. The score drum acknowledges each step and the card takes on the result's color. On release, the same bounds seed the flight into the saved deck; past results become physical leaves. The summary fans that deck and rolls the cumulative total without changing the round total. Springs run only during release and settle; there is no persistent animation.

The artwork is schematic and not a navigation map.
