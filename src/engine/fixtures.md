# fixtures.ts

Shared test fixtures for the engine suites: the design §6 default context, a qualified RSU lot, a payroll-taxed ESPP lot, a `simulatePlan` input builder, the rules resolver and year-lookup helpers. Test-only; no production module imports it.

- `CENTIME = 2`: the centime tolerance (H19).
- `CTX.yields` is copied from `RULES.yieldDefaults`, so no yield rate is hard-coded here (D15a).
- `CTX.realizedGains` is `[]` and `CTX.capitalGainsOptionByYear` is `{}` (sparse, PFU default).
- `input(lots, sales, context, horizonStartYear = 2026)`: builds the `SimulationInput` with its horizon.
- `pfu(plan, year)`: the single `YearTaxResult` of a year (Q1); the name is kept from the rev 2.x references.
