# store.ts

The FX store: owner of the cache mirror, the in-session projections, the quarantine and the single-flight
map (FX design §4.3).

- `createFxStore` reads the blob before the first snapshot, so a durable projection of today is visible at
  creation (N3).
- `getSnapshot` returns an immutable object, a new reference per mutation only (`useSyncExternalStore`).
- `commit` re-reads the fresh blob, applies the mutation to the merged maps (so a conflict is seen before any
  write) and persists once.
- `fetchOnce` is not async: the promise is the flight identity. It stamps `lastAttemptAt` when the flight starts.
- `lookupFxRate` returns `resolved`, `pending` or `unavailable`, never `null`, and never requests.
- `setManualRate` refuses an ECB-backed key (`ecb-exists`).

Tests: `store.test.ts`.
