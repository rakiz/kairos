# validate.ts

`validateSimulationInput(input, rules)` enforces design §5.2 (as amended by the arbitrations of design-etrade-import §5.9) before any computation.
It throws a plain `Error` naming the offending lot or sale on the first violation:

- Lot integrity: unique ids, integer shares > 0, `soldShares` between 0 and shares. Lot counts stay integers; fractions apply to sales only.
- Sales (Q7): `shares` finite > 0 (fractional allowed); cumulative sales per lot within the shares still held, with a 1e-6 tolerance on the aggregate. A sale is not before `availableFromDate`.
- Dates: every lot date is ISO `yyyy-mm-dd`. `availableFromDate` may differ from `vestDate` / `purchaseDate` (Q2: it is the sellable date).
- Horizon (attempt 5.13): `horizonStartYear` is an integer; every sale year >= `horizonStartYear`.
- D19 inputs: `lossRiskAbsent` boolean when set; `financialPerformance` null or finite >= 0; `performanceBudgetConsumed` finite >= 0 when set.
- Realized gains: a table; each year an integer, amounts finite. `capitalGainsOptionByYear` values PFU or BAREME.
- Prices: all finite and >= 0 (RSU vest and current prices; ESPP purchase, market value and current prices; the nullable RSU `purchasePricePerShare` when set).
- Household: `householdParts` at least the filing minimum and a multiple of `partStep`.
- ESPP: `esppExcludedFromGrossIncome` required when a payroll-taxed ESPP lot exists.

It imports the ISO guard from `util/guards.ts`.
