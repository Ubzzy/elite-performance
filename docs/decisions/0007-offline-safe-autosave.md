# 0007. Offline-safe workout autosave with client UUIDs and a pending queue

- Status: Accepted
- Date: 2026-12-26

## Context

Gyms often have poor reception, and losing a logged set is the worst failure a training log can have. Saves must survive dropped connections, reloads and retries, and a retry must never create a duplicate set.

## Decision

- Session and set ids are generated on the client with `crypto.randomUUID()`, and `saveSession` / `saveSets` are upserts on `id`, so re-sending an entry is idempotent in both adapters.
- Every logger edit is written first to a queue in `localStorage` (`ep-pending-sets`, `src/lib/training/pending-queue.ts`), keyed by record and carrying a revision number. Edits are debounced by 800 ms; completed sets are sent at once.
- `flushQueue` sends sessions first, then sets in one batch, then deletes. An entry is removed only if its revision hasn't changed since it was sent, so an edit made during an in-flight save is kept and sent next. A delete cancels a queued upsert of the same set and vice versa; sets whose session failed are held back.
- Failed writes are retried on the `online` event, every 15 s, and when the page is hidden (`use-workout-sync.ts`). After a reload, `mergePending` overlays queued writes on the stored copy.
- The queue is cleared on sign-out, so unsynced edits are not left in a shared browser.

## Alternatives considered

- **Save directly and show an error on failure.** Simple, but loses data exactly when the connection is worst.
- **A service worker with background sync.** Would also cover page loads offline, but adds a caching layer to keep correct across deploys; not built yet.
- **Server-generated ids.** Retries could create duplicates unless the client tracks what was acknowledged.

## Consequences

- The queue is a pure module with injected storage and is unit-tested (`pending-queue.test.ts`, `workout-flow.test.ts`).
- Only workout logging is queued. Food entries, check-ins and measurements save directly through the `DataStore` and show an error if the save fails.
- There is no service worker, so the app still needs a connection to load a page.
- Edits not yet synced at sign-out are discarded rather than kept.
