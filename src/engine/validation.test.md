# validation.test.ts

Tests for `validateSimulationInput` (design §5.2), each asserting one rejection or the acceptance of a valid input:

- Partial pre-sale: `0 < soldShares < shares` is accepted; selling more than the remaining shares is rejected.
- Lot integrity: `soldShares` above `shares`, duplicate lot ids, sales of an unknown lot, cumulative sales above the shares still held, negative prices (sale price and nullable RSU `purchasePricePerShare`).
- Dates: a sale before `availableFromDate`; an ISO-invalid `grantDate` (RSU) and `purchaseDate` (ESPP); an RSU `availableFromDate` that differs from `vestDate`; an ESPP `availableFromDate` that differs from `purchaseDate`.
- Household: `householdParts` below the filing minimum, and not a multiple of `partStep`; the `partStep` is read from the rules passed in (0.25 override).
- ESPP: `esppExcludedFromGrossIncome` required when the discount is taxed via payroll, not required otherwise.
