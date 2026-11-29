# Pin V4 release notes and runbook

**Candidate:** `devin/pin-v4-integration` at `085394fc2ba23ac14d10c31607b9986c7e528a7a`. The [V4 preview](https://pin-v4.pin-golf.pages.dev) is live. Production remains V3, `devin/pin-v3-course-ui` at `9b68092`. This document does not authorize a production deploy.

## What's new

- **Play:** Pocket, Standard, and Detailed recording; totals-only round entry; repeat starts that retain the saved course, tee, and layout; a Round Receipt with private fields off by default.
- **Game:** An overview, scoring and measured performance views, and History in one place. Focus explains which personal records support its recommendation.
- **Practice:** A plan based on available time and facility, actual drill minutes, repeatable benchmarks, and Course Rehearsal.
- **Courses:** Broader search, source-cited tee cards where available, and an Atlas with static hole geometry, private notes, and offline packs. No GPS.
- **Data ownership:** Records still live on the device. JSON backup and restore work without an account. Pin no longer stores provider API keys or calls cloud AI providers directly.

## Upgrade and backups

Before updating, download a V3 JSON backup from **Settings → Data → Backup & restore**. Finish or save any live round before updating that tab. In an idle tab, choose **Update & reload** when offered. The app reloads after the new service worker takes control and finishes activating. A second tab recording a round does not reload automatically.

The personal database upgrades from **Dexie v4 (native IndexedDB version 40)** to **Dexie v45 (native version 450)**. The migration adds stores without rewriting existing rows. It applies no retroactive statistics or scoring changes to saved rounds. The separate AI database upgrades from native version 10 to 30 and removes the credentials store. Users with a previously saved key get a dismissible notice on Settings home. Removing a key from Pin does not revoke it at the provider; revoke or rotate it there if it is no longer needed.

V3 JSON backups restore into V4. V4 JSON backups cover personal data, including the added portable stores, but omit AI keys and the internal sync queue. Keep the original V3 backup separately: restore replaces local personal records, and JSON backup is not a copy of all browser-local state, such as appearance or cached offline course assets.

### Rehearsal evidence

The Linux WebKit iPhone 15 profile used the published V3 artifacts and the candidate V4 build. Both HTML and worker hashes matched the recorded builds. A local server switched builds at the **same origin** without clearing the service worker, IndexedDB, or browser storage.

- **Update:** V3's **Update & reload** loaded V4 automatically with an activated worker. A second tab on an in-progress V3 round kept its original document and displayed score, with zero navigations.
- **Data:** Every V3 row matched after migration, including a complete nine-hole round, a partial round, a catalog back-nine round, a live draft, practice attempts, journal and private course notes, preferences, and settings. Dark appearance persisted.
- **AI:** A dummy legacy key was removed. The Settings notice appeared and stayed dismissed across reload.
- **Restore:** V3 and V4 JSON backups each restored through Settings into a fresh V4 browser profile. The restored V4 stores matched the upgraded database exactly.
- **Offline:** After closing the app page and taking the browser context offline, reopening returned HTTP 200 from the V4 worker. Play, Game, and Practice loaded with the migrated records and no console or page errors.
- **Existing checks at the candidate:** Vitest 242 passed; typecheck and build succeeded; full Playwright 774 passed, 82 skipped. No application code changes in this release-notes commit.

## Known limitations and device coverage

- **Courses:** 12,976 searchable entries, 1,087 with source-cited tee cards, and five with mapped geometry. Coverage is not exhaustive. Atlas distances are static approximations, not GPS or live pin distances. Some course data needs an initial online download. See [Courses](COURSES.md).
- **Analytics:** Numbers describe the player's recorded sample, not an official handicap or strokes gained. Sparse records limit what can be inferred. See [Statistics](STATISTICS.md).
- **Accounts and AI:** Sign-in and cross-device sync are not shipped. Deterministic features work locally; optional on-device model assistance requires supported Chrome. See [Sync](SYNC.md) and [Security](SECURITY.md).
- **Browser and device gap:** Rehearsal and visual audit used Linux WebKit and browser emulation, not physical iPhone hardware, macOS Safari, or an installed iOS Home Screen app. Before promotion, repeat update and offline reopen on physical Apple devices, particularly the installed iPhone experience.
- **Audit follow-ups:** Ordinary rapid in-app navigation did not reproduce asset failures; forced document replacements with delayed requests logged preload and fetch cancellation errors. Stale chunks across a real deploy rollover were not tested. Impeccable returned zero findings and focused Hallmark reported zero failures; the repository-wide Hallmark scan still reported 18 existing failures (23 at baseline).

## Production promotion and rollback

After approval, build from the clean release revision and verify the artifact hashes below before uploading. The Cloudflare Pages production branch is `main`; **this command deploys production** even if the Git checkout is on a different branch. It does not require a push to Git `main`.

```sh
npm run build
npx wrangler pages deploy dist --project-name pin-golf --branch main
```

| Candidate artifact | SHA-256 |
| --- | --- |
| `dist/index.html` | `0c4cdd4b55082ca75172fa088551f75126f5802930eb008c64ab646fd5762b10` |
| `dist/sw.js` | `877822ee2e3592d5189bf5885cf81cb02cc9059a09642c17ec20499252c16f51` |

Verify the served HTML and worker at `https://pin-golf.pages.dev` against those hashes, then smoke-test online load, activated worker, update, and offline reopening.

**Rollback:** Redeploy the known-good build from `9b68092` on `devin/pin-v3-course-ui` to the same Cloudflare Pages production branch. The V3 HTML and worker must match the following hashes; verify both locally and after redeploy.

| Rollback artifact | SHA-256 |
| --- | --- |
| `dist/index.html` | `e799c82965cc4b02e5251c05af2e4ade94c7cf07fe9f41f0180e0cb2a61f72fd` |
| `dist/sw.js` | `e1b374766d9b610034a30f1864c37af36f5c9f1e96166ae17a5e078ad1cb4968` |

Redeploying V3 rolls back the app, **not** IndexedDB or the AI-key removal. Do not tell users to clear site data. Do not assume V3 can open a migrated profile or restore a V4 backup. Preserve the migrated data and any V4 backups for recovery; if V3 data is needed, restore the pre-upgrade V3 backup in a separate clean profile.
