# Pin V4 · Security Architecture and Audit

## Scope and threat model

Pin is a static, local-first Progressive Web App hosted on Cloudflare Pages (`pin-golf.pages.dev`). All personal golf records live in the user's browser (`IndexedDB`) with no mandatory account, no developer-funded backend, and no telemetry.

Primary threats addressed in V4:

1. **Reusable API credential exposure in the browser** (release blocker identified in V3 audit §3).
2. **Unauthorized outbound leakage of private golf notes or PII** to third-party AI APIs.
3. **Prohibited analytical assistance during tournament recording.**
4. **Local database corruption or prototype pollution** via crafted backup JSON imports.
5. **Cross-database contamination** between public course data, demo fixtures, and personal records.

## 1. AI trust boundary (Brief §14)

### What changed from V3 to V4

V3 allowed users to paste reusable API keys for Gemini, OpenRouter, Groq, OpenAI, and Anthropic into IndexedDB (`pin-intelligence.credentials`) and issued direct browser `fetch()` calls (including Anthropic's `anthropic-dangerous-direct-browser-access` header).

V4 **removes all browser-stored provider API keys and all direct cloud provider `fetch()` calls**:

- `src/intelligence/ai/providers.ts` supports **only** the official Chrome built-in on-device Prompt API (`globalThis.LanguageModel`), feature-detected at runtime via `LanguageModel.availability()`. There are **zero `fetch()` calls** in `src/intelligence/ai/`.
- `src/intelligence/ai/storage.ts` upgrades `pin-intelligence` from v1 → v2 → v3:
  - v2 counts any legacy keys in `credentials`, wipes `credentials`, `usage`, and `cache`, resets `preferred` to `"chrome"`, and sets `migratedLegacyKeys: true` when legacy keys existed.
  - v3 deletes the `credentials` and `usage` object stores from IndexedDB entirely.
  - Users who previously stored keys see a **one-time dismissible notice** in Settings and Intelligence settings informing them that saved keys were removed for security. Fresh users never see the notice.
- `src/intelligence/ai/service.ts` defaults to deterministic local calculations (`source: "local"`). When the user explicitly enables on-device AI and Chrome's on-device model is available, bounded tasks run locally on-device with strict JSON schema decoding and evidence/fact verification (`matchesNoteStats`, `validFilters`, allowlisted evidence IDs). Invalid model outputs are rejected and fall back deterministically to local results.
- `src/intelligence/ask-pin.ts` provides an explicit **ChatGPT handoff**:
  - Builds a structured JSON summary of observed statistics, definitions, and sample-size limits (`buildAskContext`) — never raw private notes or PII.
  - Displays the exact prompt in a read-only preview before any action.
  - Sends nothing automatically; only copies to clipboard or opens `https://chatgpt.com/?q=...` (or `https://chatgpt.com/` when the prompt exceeds 3,800 URL characters) on an explicit user click.

### Official provider documentation verification

- **Direct browser API keys (OpenAI, Anthropic, Gemini, Groq, OpenRouter):** Official provider guidance warns against exposing reusable API keys in client-side browsers because any script or browser extension with origin access can exfiltrate the key and incur unbounded charges. Password-masked `<input type="password">` fields do not protect keys stored in IndexedDB.
- **ChatGPT subscriptions vs. API billing:** Consumer ChatGPT plans and OpenAI API credits are separate billing systems. No official, zero-backend "Sign in with ChatGPT" inference API exists for arbitrary public static PWAs. Pin therefore uses an explicit, consent-based ChatGPT web handoff rather than unofficial endpoints or session-cookie workarounds.
- **Chrome Built-in AI Prompt API:** Runs Gemini Nano locally inside Chrome when supported and user-activated; no user data leaves the device.

## 2. Tournament-mode enforcement

`hidesUnfinishedTournamentStats` (`src/domain/round-privacy.ts`) and `tournamentActive()` (`src/intelligence/ai/service.ts`) enforce a single invariant: whenever any `in-progress` round has `tournamentMode === true` or `classification === "tournament"`, Pin disables:

- All `ai.*` methods (returning `{ value: null, source: "local", state: "tournament" }`).
- On-device model checks (`testOnDeviceModel`).
- Draft note application (`applyNoteDraft`).
- ChatGPT handoff (`buildChatGptHandoff` / `buildAskContext` throws, and the UI hides the handoff section).

This suppresses analytical assistance during tournament recording without claiming universal compliance with any specific tournament committee's local rules.

## 3. Data isolation and backup integrity

Pin isolates storage into four distinct IndexedDB databases:

| Database | Contents | Included in Personal Backup? |
| --- | --- | --- |
| `pin-local` (Dexie v45) | Personal rounds, courses, notes, practice, journal, preferences, `syncChanges` | Yes (except device-local `syncChanges`) |
| `pin-demo` | Read-only sample rounds and practice fixtures | Never |
| `pin-course-data` | Offline ODbL course geometry packs | Never (public data) |
| `pin-intelligence` (Dexie v3) | Device AI toggle and short-lived on-device response cache | Never |

Backup and restore safeguards (`src/data/backup.ts`):

- `parseBackup` validates format (`pin-local-backup`), version (`1` or `2`), every core table's schema and primary key uniqueness, and rejects prototype-pollution table keys (`__proto__`, `constructor`, `prototype`).
- Extra tables added by V4 workstreams (Dexie versions 41–44) are generically backed up and validated for plain-object structure and unique primary keys before restore.
- `restoreBackup` validates the entire payload **before** opening a single atomic `"rw"` transaction across all tables, ensuring a malformed file never leaves local storage half-replaced.

## 4. Transport and response headers

Production is served over HTTPS by Cloudflare Pages. Current `public/_headers` sets strict cache rules (`no-cache` on `/`, `/index.html`, `/sw.js`, `/manifest.webmanifest`; `immutable` on hashed `/assets/*`).

Recommended hardening headers to add in `public/_headers` during final release integration (after verifying Workbox precache and WebGL/Canvas compatibility in WebKit and Chromium):

- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `Permissions-Policy: camera=(), microphone=(self), geolocation=(self)` (restricting microphone to optional voice note dictation and geolocation to optional foreground course distance)
- `Content-Security-Policy`: `default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'` (zero third-party `connect-src` origins required in local-only mode).

## 5. Future sync security invariants

Any future implementation of `docs/v4/SYNC.md` must preserve:

- Server-side Google ID-token verification against Google JWKS (`iss`, `aud`, `exp`, `email_verified`).
- `HttpOnly; Secure; SameSite=Lax` session cookies (no tokens in `localStorage`/IndexedDB).
- Mandatory `WHERE user_sub = ?` scoping on every SQL query.
- Secrets stored exclusively in Cloudflare Wrangler secrets, never in client bundles or git history.
