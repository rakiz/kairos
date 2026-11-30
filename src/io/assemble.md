# assemble.ts

Lot assembly of the E*TRADE import (design-etrade-import §7.2, §5.8, §5.9, §7.4 items 7–8; design-import-completion-ux
§4, §5.1). Pure over its arguments: `assembleEtradeImport(result, manual, rules)` turns the mapper result and the
user's manual inputs into domain lots, sales and realized-gain entries, applies the defaults the files cannot
supply, and lists the gaps that still block the commit.

- `ManualInputs`: the user's answers. `isQualified` per grant (Q1); `vestPriceByLot` for a tranche; `sellableFromByLot`;
  `budgetConsumedByLot` for the unpriced part of a lot's pre-horizon quantity (D19, see below); `residualSalePrice` for
  a sale after the horizon (§5.7); `capitalGainsByYear`; `qualifiedGainByYear` and `acknowledgedYears` for incomplete
  years (R2-B4); `grantDateByLot`; `discountTaxedByLot` for the payroll flag of an ESPP discount.
- `AssembledImport`: `lots` (each with `currencyFlag: true`, USD, its `pending` gaps and its `hypotheses`),
  `sales`, `realizedGains` (`qualifiedGain` null when incomplete, never a zero; `hypotheses` of the year),
  `esppExcludedFromGrossIncome` (derived from `discountTaxedViaPayroll`), the flat `pending` list, and
  `hypotheses`: every default applied, one entry per distinct `(field, subject)` pair (§3.3).
- `canCommit`: true when no pending gap is blocking. `committedLots`: the lots with no blocking gap.

Defaults (§4, §5.1) — the precedence is USER > MAPPER > DEFAULT, so a user's answer always wins:

- `isQualified`: not qualified until the user says otherwise; one entry per grant, fiscal (a).
- `vestPricePerShare`: the mapper's proposal for an unvested tranche (fiscal, `propose`), the account price for a
  vested lot with no price source (fiscal, `hypothese`) (b, b').
- `availableFromDate`: the mapper's date when the files carry one, else vest + 365 days for an RSU, the purchase date for an ESPP (e, §13).
- `grantDate`: the mapper's date when the files carry one, else the first acquisition date of the grant (f).
- `discountTaxedViaPayroll`: the mapper's value when it has one, else its payroll proposal (g). When the files carry
  neither a value nor a proposal, no proposal is invented: the field stays blocking.
- `capitalGains`: 0 until the user enters another figure; no fiscal effect (c1, D3).
- `residualSalePrice`: the mapper's price when it has one, else the account price for a sale after the horizon (d).
- Each default carries a `HypothesisEntry` (see `hypotheses.ts`); a value the user supplied carries none.

Blocking gaps — only what the files cannot supply (§4 c3, h, i, j):

- the incomplete year: its `qualifiedGain` and its acknowledgement;
- the ESPP purchase price and market value when the files carry none;
- the payroll taxation of an ESPP discount when neither a value nor a proposal is in the files;
- `performanceBudgetConsumed` for the unpriced part of a lot's pre-horizon quantity (D19);
- `currentPricePerShare` when the snapshot has no price at all.
- A sale after the horizon with no account price to fall back on stays blocking: no default can be honest.

Attachment (§5.4): a lot carries the entries of its own fields, of its sale keys and of its grant's qualification;
a year carries its own. The flat list counts the distinct `(field, subject)` pairs, so a grant entry attached to
every lot of its grant is counted once.

Other decisions:

- D19 `performanceBudgetConsumed` is DERIVED (§5.8, slice-3 arbitration) from `result.preHorizonSales`, the
  priced pre-horizon lines in sale order, matched to a lot by `lotKey` = lot id.
- Manual remaining (partial derivation): a lot whose pre-horizon quantity (`soldBeforeHorizon`) exceeds the
  quantity of its priced lines carries an unpriced residual. For that lot only, the manual entry in
  `budgetConsumedByLot` is an ADDEND for the unpriced part: final value = derived priced part + entry. Blocking
  until entered. A lot with no unpriced part ignores any entry and needs none.
- `currentPricePerShare` of every lot is the account price: the mapper's `accountPricePerShare` (one derived field,
  §5.3), with an RSU lot's value as fallback. The fallback is defensive only: the mapper gives every RSU lot the same canonical price, so it never differs. No price at all: blocking.
- `currency` is `USD` for every imported lot (Q5), flagged; `holder` is the placeholder `client` (manual-optional
  in the UI, not yet collected).
- `rsuLotId(parsed)` / `esppLotId(parsed)`: the lot id of a parsed lot, exported so the completion form addresses the same ids.
- `isEsppLotId(id)`: true when the whole id is `ESPP:<ISO date>` (assemble.ts:221); an RSU id may embed a grant number that starts with `ESPP:`, so no prefix test.
- `performanceBudgetConsumedOf(lot, pricedSales, rules)`: the D19 split reused from `engine/cession.ts`
  (`capitalGainOnSale`, `performanceBudgetLeft`, `cessionRegimeOf`). The sequence is the lot's own priced
  pre-horizon sales in date order; each sale sees the shares sold before it (soldShares starts at 0) and the
  budget consumed so far. The lot's stored `soldShares` and `performanceBudgetConsumed` are not read.
- `assembleEtradeImport(result, manual, rules)`: `rules` is required (the engine split needs them).
- `nonSimulableLots(lots)`: the B6 refusal list (non-EUR lots, by label).
