# objective.ts

The metric `W_r` and the report figures of one candidate (optimizer design §3.1, §3.5, §7.3). No tax math: every euro of proceeds and tax comes from `simulatePlan` (§6.4).

- `rowSet(plan, start, E)`: the rows of the engine plan ∩ [start, E+2] (invariant (i)); filtered, never rescaled (OPT-15).
- `wMetric(rows, r, E)`: Σ `N_y·(1+r)^(E−y)` on raw nets `{ year, net }`, `N_y = proceeds − totalTax`. Pure; the OPT-1 arithmetic is checked without the engine.
- `netOf(row)` (`:31`): exports the raw `{ year, net }` view of an engine row for the §5.5 re-weight by `optimize.ts` — zero new `simulatePlan` calls.
- `residualsOf(lots, tranches, params, ctx, E)` (`:113`): exports the sellable-by-E residual value at E for the §5.5 `grossResidual` re-weight by `optimize.ts`, using the same ledger arithmetic as `evaluateCandidate`.
- `sellableUniverse(lots, E)`: U (§3.5) — shares with `availableFromDate` ≤ 31 December E at the session day; fixed per run, the conversion denominator.
- `firstDayAfter(sellableIso, years)` (§7.3): the first calendar day strictly after the anniversary computed by the `holdingExceeds` rule (target year = sellable year + `years`; a 29 February sellable date maps to 28 February in a non-leap target); the anniversary + 1 calendar day via `addDays`.
- `evaluateCandidate(input)`:
  1. sales = the candidate's tranches through `engineSales` (project.ts, exported) +, under `netLiquidation`, one scoring sale per lot sellable by 31 December E with a residual: the whole residual on `${E+1}-01-01` at `currentPricePerShare × priceFactor(params, ctx, E+1)` (§3.1). Dust ≤ 1e-9 shares is not sold. The scoring sales are NOT plan tranches: they never reach the ledgers, the palier or the guardrails.
  2. one `simulatePlan` call on the engine copies (original `soldShares` untouched), `horizonStartYear` = the session year.
  3. `rows` = the plan ∩ [start, E+2]; `w` = Σ `N_y·(1+r)^(E−y)`; under `grossResidual` no scoring sale is added and `w` gains the sellable residual at E (undiscounted, untaxed, pro-holding).
  4. figures: `cashToE` (C_r, rows ≤ E), `conversion` (sold in the horizon / U), `residualShares` / `residualValueAtE` (ALL held shares at E, gross on the price path at E), `deconcentration` = `residualValueAtE / (residualValueAtE + cashToE)` (0 when the position is empty), `unsellableShares` (lots sellable only after 31 December E — the backlog flag, §3.5), `scoringSales`.
- Reading notes: the residual valued in `w` spans the sellable-by-E lots only (a fraction of the §3.5 residual can never contribute to W); the §3.5 report figure (`residualShares`, `residualValueAtE`, the de-concentration numerator) covers every held share, unsellable included.
