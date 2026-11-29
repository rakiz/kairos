# assemble.ts

Lot assembly of the E*TRADE import (design-etrade-import §7.2, §5.8, §5.9, §7.4 items 7–8). Pure over its
arguments: `assembleEtradeImport(result, manual, rules)` turns the mapper result and the user's manual inputs into
domain lots, sales and realized-gain entries, and lists every gap that blocks the commit.

- `ManualInputs`: the user's answers. `isQualified` per grant (Q1, blocking); `vestPriceByLot` accepted or
  edited for unvested lots (W5, blocking); `sellableFromByLot` when §5.2 finds no date (blocking);
  `budgetConsumedByLot` for the unpriced part of a lot's pre-horizon quantity (D19, blocking, see below); `residualSalePrice` for
  post-horizon residuals (§5.7, blocking); `capitalGainsByYear` for EVERY past-sale year (blocking); `qualifiedGainByYear`
  and `acknowledgedYears` for incomplete years (R2-B4, blocking); `grantDateByLot` (blocking) and
  `discountTaxedByLot` (the accepted or edited payroll flag, W5, blocking).
- `AssembledImport`: `lots` (each with `currencyFlag: true`, USD, and its `pending` gaps), `sales`,
  `realizedGains` (`qualifiedGain` null when incomplete, never a zero), `esppExcludedFromGrossIncome`
  (derived from `discountTaxedViaPayroll`), and the flat `pending` list.
- `canCommit`: true when no pending gap is blocking. `committedLots`: the lots with no blocking gap.
- Draft values: a blocking gap leaves a placeholder (0, false, "") in the domain field. Only `committedLots`
  and `canCommit` may be used to commit; the placeholders are never committed.
- `performanceBudgetConsumedOf(lot, pricedSales, rules)`: the D19 split reused from `engine/cession.ts`
  (`capitalGainOnSale`, `performanceBudgetLeft`, `cessionRegimeOf`). The sequence is the lot's own priced
  pre-horizon sales in date order; each sale sees the shares sold before it (soldShares starts at 0) and the
  budget consumed so far. The lot's stored `soldShares` and `performanceBudgetConsumed` are not read.
- `assembleEtradeImport(result, manual, rules)`: `rules` is required (the engine split needs them).
- `nonSimulableLots(lots)`: the B6 refusal list (non-EUR lots, by label).

Decisions:
- D19 `performanceBudgetConsumed` is DERIVED (§5.8, slice-3 arbitration) from `result.preHorizonSales`, the
  priced pre-horizon lines in sale order, matched to a lot by `lotKey` = lot id.
- Manual remaining (partial derivation): a lot whose pre-horizon quantity (`soldBeforeHorizon`) exceeds the
  quantity of its priced lines carries an unpriced residual. For that lot only, the manual entry in
  `budgetConsumedByLot` is an ADDEND for the unpriced part: final value = derived priced part + entry. Blocking
  until entered. A lot with no unpriced part ignores any entry and needs none.
- `currentPricePerShare` of every lot is the account price: the mapper's `accountPricePerShare` (one derived field,
  §5.3, attempt 9.6), with an RSU lot's value as fallback. The fallback is defensive only: the mapper gives every RSU lot the same canonical price, so it never differs. No price at all: blocking.
- `currency` is `USD` for every imported lot (Q5), flagged; `holder` is the placeholder `client` (manual-optional
  in the UI, not yet collected).
- Blocking gaps raised: isQualified, unvested vest price, sellable date, performanceBudgetConsumed (lot with
  an unpriced pre-horizon part), residual sale price, incomplete-year acknowledgement and qualifiedGain, grant date,
  discountTaxedViaPayroll (no accepted value), and capitalGains of EVERY past-sale year (attempt 9.6: the mapper marks
  it manual-required on every year, so no year is blocking-free). There is no non-blocking capital-gains case.
- `rsuLotId(parsed)` / `esppLotId(parsed)` (attempt 9.4): the lot id of a parsed lot, exported so the completion form addresses the same ids. No logic change.
- attempt 9.6: a complete year keeps its derived `qualifiedGain` and takes `capitalGains` from `capitalGainsByYear` (blocking). An unaccepted `discountTaxedViaPayroll` proposal blocks (no silent `true`).
- attempt 9.5: an incomplete year takes its `qualifiedGain` from `qualifiedGainByYear` (manual, blocking until set) and its `capitalGains` from `capitalGainsByYear`; both are required with the acknowledgement (§7.4.7c, validate.ts:87-92).
