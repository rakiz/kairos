# useFxRates.ts

React binding of the FX store (FX design §4.3, §8.7).

- `useFxSnapshot` is `useSyncExternalStore` over the store's subscribe and snapshot.
- `useFxRates` resolves the requested pairs in an effect keyed on a stable sorted string, so a notification
  does not re-run it. It arms one refresh timer and one `visibilitychange` listener only while a pair is
  provisional; the resolver's freshness rule decides whether a refresh issues a request.
- Cleanup removes only the timer and the listener: it never aborts a shared request (M2).

Tests: `useFxRates.test.tsx`.
