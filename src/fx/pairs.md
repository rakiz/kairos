# pairs.ts

Which `(currency, date)` pairs a dossier needs, the single source of truth for the dates a conversion asks for
(FX design §4.4).

- `requiredRateDates(lot, todayIso)`: `[]` for an EUR lot or a lot excluded without a rate (a non-null
  `financialPerformance`, or a non-zero `performanceBudgetConsumed`). Otherwise the sorted unique set of
  `{vestDate | purchaseDate, todayIso}`: the acquisition rate and the current-price rate (O3b).
- `requiredPairs(lots, todayIso)`: the deduplicated pairs over the dossier, the input of the App-level resolution.

Tests: `pairs.test.ts`, covering the EUR, excluded, RSU and ESPP cases and the deduplication.
