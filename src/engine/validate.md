# validate.ts

`validateSimulationInput(input, rules)` enforces design §5.2 before any computation.
It throws a plain `Error` naming the offending lot or sale on the first violation:

- Lot integrity: unique ids, integer shares, `soldShares` between 0 and shares, cumulative sales within the shares still held.
- Dates: every lot date is ISO `yyyy-mm-dd`. The date that drives vest-year income must match its lot definition: RSU `availableFromDate` equals `vestDate`; ESPP `availableFromDate` equals `purchaseDate`. A sale is not before `availableFromDate`.
- Prices: all finite and >= 0 (RSU vest and current prices; ESPP purchase, market value and current prices; the nullable RSU `purchasePricePerShare` when set).
- Household: `householdParts` at least the filing minimum and a multiple of `partStep`.
- ESPP: `esppExcludedFromGrossIncome` required when a payroll-taxed ESPP lot exists.

It imports the ISO guard from `util/guards.ts`.
