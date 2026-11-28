# year.ts

Per-year engine: qualified sales, acquisition-year income and the tax of one year.

- `yearOf`: calendar year of an ISO date.
- `acquisitionYear(lot)`: vest year for RSU, purchase year for ESPP (Q2). Never `availableFromDate`.
- `allocateSales`: qualified sales of the year in date order; the cap is consumed in that order (D1). Returns cap split and proceeds. D19 is not here: it is routed in `cession.ts`.
- `vestIncome`: acquisition-year salary items (non-qualified RSU, ESPP discount split by payroll flag), on the remaining shares `shares - soldShares` (D16). Pre-horizon acquisitions never reach a simulated year (H28).
- `computeYear(facts, resolved, ctx)`: returns ONE `YearTaxResult` (Q1). The option `capitalGainsOptionByYear[year]` (default `regimeDefault`, PFU) applies to `pfuEligibleGain = cessionPfuGain + legacyCapitalGainNet` only (B4, H27):
  - PFU: flat 12.8 % on `pfuEligibleGain` added to the IR; BAREME: `pfuEligibleGain` in the household base and in the CSG deduction base.
  - PS 18.6 % on `pfuEligibleGain` and 18.6 % qualified fraction under both options.
  - D19 salary part (`cessionSalaryGain`): in the salary base, levies `cessionLevies`, RFR; never a flat tax.
  - CSG carry N+1 = 6.8 % x (qualified within-cap taxable + over-cap gross + BAREME schedule gain); the D19 salary part is excluded (H24).
  - RFR (H17) = gross items + cession salary + PFU-eligible gain. CEHR on RFR.
  - Takes `ResolvedYearRules` rather than `TaxRules` because `YearTaxResult` needs `frozenAssumption` and `noRulesForYear` (deviation from design §3, marked in the source).

Values stay unrounded here; `simulate.ts` rounds to the centime at output (H19). Zero rate constants: every rate is read from the rules (D15b).
