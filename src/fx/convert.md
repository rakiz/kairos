# convert.ts

The conversion boundary of the dossier: turns a stored lot into its EUR view, or reports why it cannot be
converted (FX design §4.4).

- `toReportedLot(lot, lookup, todayIso)`: EUR lots pass through with the same reference and ask no rate (W9).
  D19 amounts (`financialPerformance` non-null) and non-zero `performanceBudgetConsumed` are excluded before any
  rate is asked.
- Dates come from `requiredRateDates` (no duplicated date list). A failed pair (`unavailable`) excludes the lot
  with "taux indisponible" or "taux en conflit avec le cache"; a pending pair gives status `pending` (D4). A
  missing rate is never read as 0.
- The EUR view sets `currency: "EUR"`, converts each money field at its own date (vest/purchase, or today for
  the current price), and nulls `offeringStartFmv`. `original` carries the currency and the deduplicated rates.
  The raw lot is not modified.

Tests: `convert.test.ts`.

Reasons: a `cache-conflict` gives "taux en conflit avec le cache"; a `future-date` gives "date future : taux non publié" (mn3); every other unavailable kind gives "taux indisponible" (the detail stays in the store's error, not in the figure).

- `convertAmount(value, currency, date, lookup)`: the primitive used by the import preview (FX design §6 Deliverable 3). Takes only numbers and strings, so no `io` type crosses into `src/fx/`. `converted` carries `eur = value * rate` and the `FxRate` (for its effective date); `pending` carries "conversion en attente du taux BCE"; `excluded` carries the reason of the failed pair (same wording as above). Neither non-converted status carries a figure.
