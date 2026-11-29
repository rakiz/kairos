# store.test.ts

Covers `resolveFxRate`, `lookupFxRate` and `createFxStore` with injected `fetch`, clock and
storage. The cascade (§8.5): final vs provisional by the finality horizon, same-day projection
then published body, cache/alias single-GET, series/future short-circuits, typed failures
(404/offline/timeout/HTML/cache-conflict), manual entries, quarantine and single-flight. Also
the store oracles (§8.4): durable-projection snapshot, stable snapshot reference, attempt
stamping never persisted, and the exact GET URL with its fixed init surface (no headers, no
body). No real network.
