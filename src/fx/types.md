# types.ts

Shapes of the FX layer (FX design §4.1), no logic.

- `FxRate`: one resolved conversion factor, EUR per 1 unit of `currency`. `effectiveDate` is the ECB
  publication date (<= `requestedDate`); `provisional` is true only for an ECB projection.
- `FxErrorKind`: the closed set of failures. `invalid-input`, `future-date` and `before-series` are
  deterministic and never reach the network; the others come from a request or the cache.
- `FxResult`: a discriminated union, so callers must check `ok` before reading `fx`.
- `FxRateBasis` repeats the literal of `src/types/rules.ts`; only `spotAtDate` is supported (Q5).
- Layout deviation (recorded, not refactored): FX design §4.1 places `FxPair`, `FxPolicy`, `FxLookup`,
  `FxSnapshot` and `FxStore` in `types.ts`; they live in `pairs.ts` (`FxPair`), `store.ts` (`FxPolicy`,
  `FxLookup`, `FxSnapshot`, `FxStore`) and `resolve.ts` (`FxCore`, `ResolveDeps`, `ResolveInput`) instead.
  The public shapes conform to §4.1 as amended in rev 6 (`FxLookup.state`, `reason: FxErrorKind`, the
  readonly `string[]` snapshot key lists, the full `FxError` via the `quarantined(key)`/`refreshFailed(key)`
  accessors); only the LOCATION of the types (`store.ts`/`pairs.ts`/`resolve.ts` rather than `types.ts`)
  remains a recorded deviation, and no code moves until deliverable 2 reads them.
