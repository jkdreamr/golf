# Pin Stack

Open `index.html` directly to try the prototype. The HTML, CSS and JavaScript use no build step, runtime dependencies or network assets. Start a round to create a local scorecard, or open **View Sample Round** to browse an independent 18-hole scorecard. Juniper Ridge and the sample scores are fictional.

Drag up or down on the hole card to change strokes. Swipe up from the card's bottom grip to save; the **Finish Hole** button does the same thing. Tap or keyboard controls cover each gesture, and the interface honors the system's reduced-motion preference. Data stays in this prototype's browser storage, separate from Pin's production database.

- [Reference board](reference-board.jpg) and [source credits](refs/sources.json)
- [References vs. concept](comparison-board.jpg)
- [Interaction frame strip](motion-strip.jpg)
- [WebKit captures](shots/) at 390 × 844 and 1440 × 900

## Design review

DailyMe's one dominant read and anchored action set the hierarchy. Holeswing suggested keeping golf entry on one surface. Strava provided the course-visual cue and Nike Run Club showed how a single oversized number can carry a live activity. The green is course terrain or an under-par result; over-par orange and neutral par have text labels too.

The card is the interaction, not a container for independent widgets. The score drum acknowledges each step. On release, the same bounds seed the transition into the saved deck; past results become physical leaves. The summary fans that deck instead of replacing it with a dashboard. The surrounding layout stays still. Springs run only during release and settle; no autoplay or persistent animation runs.

Only a light appearance is included. The artwork is schematic and not a navigation map.
