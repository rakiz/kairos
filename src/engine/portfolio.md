# portfolio.ts

Pure functions over the client's lots, for the Diagnostic module. No React, no rules import: the
caller passes the `TaxRules` it needs (`validationError`).

- Totals take the EUR views of the lots: the caller converts each lot first (`toReportedLot`, `fx/convert.ts`). No function here filters by currency.
- `isAcquired(lot)`: ESPP shares count as acquired; RSU shares once `status === "vested"`.
- `heldShares(lot)`: `shares - soldShares`.
- `lotMarketValue(lot)`: held shares x `currentPricePerShare` (cours de référence).
- `lotAcquisitionBasis(lot)`: RSU `vestPricePerShare`; ESPP `marketValueAtPurchasePerShare`. The ESPP
  discount is the acquisition gain already, so it is not counted as latent gain.
- `lotLatentGain(lot)`: held shares x (current - basis).
- `marketValue(lots)`, `latentGain(lots)`: sums.
- `concentrationRatio(lots, otherInvestableAssets)`: `{ vested, all }`, each `stock / (stock + other)`,
  `null` when the denominator is zero. `vested` uses acquired lots only, `all` every lot.
- `isConcentrationAlert(ratio, rules)`: true when the ratio is above `rules.pedagogy.concentrationAlertRatio`
  (0.5 in `tax-rules-2026.json`). Editorial reading threshold, not a tax parameter; never typed in code.
- `validationError(lots, context, rules)`: runs `validateSimulationInput` on the portfolio (no sales; `horizonStartYear` = `rules.taxYear` as an inert stand-in, attempt 5.13) and
  returns `null` or the engine's message, unchanged (English). Translation is the UI's job, see
  `util/engineMessages.md`; the engine stays language-free.

Tests: `portfolio.test.ts`, hand-computed on a 3-lot portfolio (13 800 value, 3 300 latent, 0.49 / 0.575), plus the threshold read from the rules.
