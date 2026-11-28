# year.ts

Per-year engine: sale aggregation, vest-year income and the tax of one year under both regimes.

- `allocateSales`: sales of the year in date order; the qualified cap is consumed in that order (D1). Returns cap split, proceeds and per-sale capital gains.
- `vestIncome`: vest-year salary items (non-qualified RSU, ESPP discount split by payroll flag). Keyed on `availableFromDate`, computed on the remaining shares `shares - soldShares` (D16).
- `computeYear(facts, resolved, ctx)`: returns PFU and BAREME results. Takes `ResolvedYearRules` rather than `TaxRules` because `YearTaxResult` needs `frozenAssumption` and `noRulesForYear` (deviation from design §3, marked in the source). Barème-only scope for the capital gain in the household base (H4); CSG deduction generated in N, consumed by the caller in N+1; RFR for CEHR (H17); attributable IR (H12).

Values stay unrounded here; `simulate.ts` rounds to the centime at output (H19).
