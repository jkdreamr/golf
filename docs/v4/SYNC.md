# Pin V4 · Optional Google Sign-In and Cross-Device Sync Architecture

## Status in V4

Pin V4 remains **100% local-first with zero required accounts, zero backend secrets, and $0 operating cost**.

Live cloud sync is **not deployed** in this release because activating Google Sign-In and Cloudflare D1 requires provisioning a Google Cloud OAuth Client ID and a Cloudflare D1 binding outside the static-only Pages deployment. Rather than shipping unverified or insecure sync code, V4 ships:

1. **This architecture specification** for a zero-cost Cloudflare free-tier implementation.
2. **Local groundwork in IndexedDB (`pin-local` Dexie v45)**:
   - Stable UUID record IDs across personal domain tables (`rounds`, `aggregateRounds`, `courses`, `templates`, `routines`, `practiceSessions`, `journalEntries`).
   - An additive `syncChanges` table (`&id, [table+recordId], table, updatedAt, syncedAt`) with `recordSyncChange`, `listPendingSyncChanges`, and `markSyncChangesSynced` in `src/data/database.ts`.
   - Generic portable JSON backup and restore (`src/data/backup.ts`) that covers all V3 and V4 tables (including Dexie versions 41–44) while excluding device-local `syncChanges` queue metadata.

The assigned 41–44 stores retain the backup schema for course pack metadata, shots, club profiles and rehearsal plans. The current features still use the course pack cache, embedded round shots, derived club profiles and practice snapshots respectively; they do not double-write to those stores.

The queue is **unwired groundwork**. Production write paths do not call `recordSyncChange`, so V4 does not track edits or deletions for upload. Restore currently clears the unused queue. Before shipping sync, make write paths enqueue changes atomically with local edits. A restore must pause incremental sync, preserve pending deletion tombstones, and reconcile a full snapshot against the account before resuming; absence from a backup alone must not become a remote deletion.

## Design principles

- **Optional forever:** Anonymous local use must never be degraded, nagged, or blocked.
- **Minimal identity scopes:** Request only `openid email profile` via Google Identity Services (GIS). Never request Gmail, Drive, Calendar, or Contacts permissions.
- **Server-side token validation only:** Never trust a client-supplied `userId` or decode a JWT client-side for authorization.
- **Per-user isolation:** Every database read, write, export, and delete binds `WHERE user_sub = ?` from the verified server session.
- **Zero paid services:** Stay strictly inside Cloudflare's free tier with hard per-user rate caps and graceful fallback to local-only mode.

## Target architecture (Cloudflare Free Tier)

```text
Browser PWA (IndexedDB + Dexie v45 syncChanges)
   │  1. GIS ID Token (POST /api/auth/google)
   │  2. Signed HttpOnly session cookie on subsequent calls
   ▼
Cloudflare Pages Functions (same origin, no CORS wildcards)
   │  - Verifies Google ID token against Google JWKS
   │  - Enforces per-user rate limits & payload caps
   │  - Binds user_sub from verified HMAC session cookie
   ▼
Cloudflare D1 (SQLite)
   - users(sub, email, created_at, updated_at)
   - sync_records(user_sub, table_name, record_id, op, payload_json, updated_at, deleted_at, server_seq)
```

### 1. Authentication flow (Google Identity Services)

1. The user clicks **Continue with Google** in Settings (opt-in only).
2. Google Identity Services returns a short-lived Google ID token (JWT) to the browser callback.
3. The browser sends the ID token over HTTPS to `POST /api/auth/google` on the same Pages origin.
4. The Pages Function verifies the JWT **server-side** using Web Crypto:
   - Fetches Google's public JWKS from `https://www.googleapis.com/oauth2/v3/certs` (cached in memory/Cache API respecting `Cache-Control: max-age`).
   - Verifies RS256 signature against the matching `kid`.
   - Verifies `iss` is `https://accounts.google.com` or `accounts.google.com`.
   - Verifies `aud` matches the exact `GOOGLE_CLIENT_ID` Wrangler secret.
   - Verifies `exp > now` and `email_verified === true`.
5. On success, the Function upserts `users(sub)` and issues a signed session cookie (`HttpOnly; Secure; SameSite=Lax; Path=/api; Max-Age=2592000`) signed with HMAC-SHA256 using a server-only `SESSION_SIGNING_KEY` Wrangler secret.
6. Neither the Google ID token nor any long-lived credential is stored in `localStorage` or IndexedDB.

### 2. Data model and per-user ownership (Cloudflare D1)

```sql
CREATE TABLE users (
  sub TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE sync_records (
  user_sub TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  op TEXT NOT NULL CHECK (op IN ('upsert', 'delete')),
  payload_json TEXT,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  server_seq INTEGER NOT NULL,
  PRIMARY KEY (user_sub, table_name, record_id)
);

CREATE INDEX idx_sync_user_seq ON sync_records (user_sub, server_seq);
```

- `table_name` is validated against an explicit allowlist of personal tables (`rounds`, `aggregateRounds`, `courses`, `courseHoleNotes`, `templates`, `routines`, `practiceSessions`, `journalEntries`, `settings`, `preferences`, plus approved V4 personal tables). Public course catalog packs (`pin-course-data`) are **never** synced to user storage.
- Every SQL statement requires `user_sub = ?` derived strictly from the verified session cookie.
- Max payload size per record is capped (e.g., 64 KB) and max batch size per push is capped (e.g., 100 records) to prevent storage abuse.

### 3. Sync protocol, conflict resolution, and deletion propagation

- **Pull (`GET /api/sync/changes?since=<seq>&limit=200`):** Returns records for `user_sub` with `server_seq > since` ordered by `server_seq ASC`, plus `latest_seq` and `has_more`.
- **Push (`POST /api/sync/changes`):** Accepts batched pending entries from the local `syncChanges` table. For each entry:
  - Compares incoming `updated_at` against the stored row's `updated_at`.
  - **Last-Write-Wins (LWW):** If incoming `updated_at` is newer (or equal with deterministic tie-breaker), updates the row and assigns a new monotonic `server_seq` for that user. If older, returns the winning server record so the client reconciles without silent data loss.
  - **In-progress round hole safety:** For `rounds` in `in-progress` status edited offline on two devices, the client merges `holes[i]` by preserving played holes edited on either device before pushing the reconciled record.
- **Deletion propagation:** Deleting a record writes a tombstone (`op = 'delete'`, `payload_json = NULL`, `deleted_at = now`, new `server_seq`). Tombstones are retained for **90 days** so offline devices observe deletions on their next pull. A device whose `last_synced_seq` is older than the oldest retained tombstone performs a full snapshot pull.
- **Anonymous-to-signed-in migration:** On first sign-in, existing local IndexedDB records are never wiped. Pin pulls remote records first, merges by stable record `id` (keeping both when IDs differ, applying LWW when IDs match), and pushes local-only records from `syncChanges`.

### 4. Account export, deletion, and failure states

- **Account export (`GET /api/account/export`):** Streams a standard `pin-local-backup` v2 JSON file containing all active (non-deleted) rows for `user_sub`.
- **Account deletion (`DELETE /api/account`):** Deletes all rows for `user_sub` across `sync_records` and `users` inside a D1 batch transaction, then clears the session cookie. Local IndexedDB data on the current device remains intact unless the user separately chooses to clear local storage.
- **Failure states:** Network errors, 401 expiry, or quota limits never block recording or practice. Pending changes remain safely in `syncChanges` with `syncedAt: null` and retry with exponential backoff when connectivity returns.

## Free-tier limits and operating cost estimate

| Cloudflare Resource | Free-Tier Limit | Estimated Usage per Active Golfer / Day | Approximate Capacity at $0/mo |
| --- | --- | --- | --- |
| Pages static hosting | Unlimited requests, 500 builds/mo | Static shell + cached packs | Unlimited |
| Pages Functions / Workers | 100,000 requests/day | 5–15 sync requests/day | ~6,000–20,000 DAU |
| D1 row reads | 5,000,000 rows/day | 20–100 rows/day | ~50,000 DAU |
| D1 row writes | 100,000 rows/day | 10–50 rows/day | **~2,000 DAU** (primary ceiling) |
| D1 storage | 5 GB total | ~0.5–2 MB/golfer/year | ~2,500–10,000 golfers/year |

**Primary bottleneck:** D1's 100,000 rows written/day free limit. Batching local edits (debouncing autosave sync pushes to once every 15–30 seconds or on hole finish rather than every keystroke) keeps writes per round under ~25 rows. Hard per-user daily write caps (e.g., 500 writes/day/user) prevent any single user or bug from exhausting the free tier. Billing is never enabled automatically; if quota is reached, the Function returns `503` and clients continue seamlessly in local-only mode.

## Prerequisites to activate sync in a future release

1. Create a Google Cloud OAuth 2.0 Web Client ID authorized for the production origin (`https://pin-golf.pages.dev`).
2. Provision a Cloudflare D1 database (`wrangler d1 create pin-sync`) and bind it in `wrangler.toml`.
3. Set `GOOGLE_CLIENT_ID` and `SESSION_SIGNING_KEY` via `wrangler pages secret put` (never committed to git).
4. Add Pages Functions under `functions/api/` implementing the endpoints above and wire the optional **Continue with Google** row in Settings.
