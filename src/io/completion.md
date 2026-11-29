# completion.ts

Commit payload of the E*TRADE import (§7.4 items 7-8). Pure.

- `OptionalLotFields` / `OptionalInputs`: the non-blocking lot fields of §7.4.7 (holder, ageDate and plannedSaleYear for
  RSU lots only, financialPerformance, lossRiskAbsent). ESPP lots have no ageDate or plannedSaleYear in the domain.
- `applyOptional(lot, optional)`: applies the optional fields over the assembled defaults (holder `client`, ageDate and
  plannedSaleYear null, financialPerformance null, lossRiskAbsent false). An empty holder keeps the default.
- `commitPayload(assembled, optional)`: `lots` = `committedLots` (no blocking gap) with the optional fields applied;
  `sales` = the priced sales (a null price is never committed); `realizedGains` = the years with both a qualifiedGain and
  a capitalGains value; `skippedYears` = the other years (never a zero substituted); `esppExcludedFromGrossIncome` =
  the assembled derivation.
- `ImportSummary` / `summaryOf(payload)`: counts only (RSU lots, ESPP lots, sales, realized years, skipped years).
  No client value leaves the completion view.
- `mergeRealizedGains(existing, incoming)`: the import replaces the entries of its own years and keeps the others.

- attempt 9.6: every past-sale year lands once both values are known (a complete year: its derived qualifiedGain and its capitalGains). The skip branch is a defensive report only: the commit gate keeps capitalGains required for every year.
- attempt 9.5: an incomplete year is landed when the user entered both numbers (the gate requires them); the skip branch remains as a defensive report. `ImportSummary.skippedLotIds`: the incoming lot ids the store skipped because the id already existed (ids only, no client value).
