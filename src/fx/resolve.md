# resolve.ts

The FX resolution cascade (FX design §4.2): validate, deterministic pre-series, cache, quarantine, one GET,
parse, write.

- `resolveFxRate` is synchronous up to `store.fetchOnce`, so StrictMode's double effect joins one flight.
- `cachedFx` reads published facts first (rate, alias; a published rate for X next to an alias X -> Y other than X is a read-side `cache-conflict`, quarantined, no request), then the durable today projection, then the in-session
  projection, then the manual fallback. A projection is `due` when `max(observedAt, lastAttemptAt)` is older
  than the freshness window (F2).
- A revalidation of any projection (durable or session) adds `&expand=providers`, so the edge key differs from the
  pre-publication body (R14).
- `requestRate` is the only network call: GET, `credentials: "omit"`, `referrerPolicy: "no-referrer"`,
  `cache: "no-store"`, no body and no header. A timeout is the only abort; a caller unmount never aborts it.
- `commitFetched` / `writeFetched` apply the published / session / durable-projection split (M1, D1).
- `failure` keeps a usable projection (`refreshFailed`) or quarantines the pair.

Tests: `store.test.ts` (FX design §8.4 and §8.5 oracles).
