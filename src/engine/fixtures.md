# fixtures.ts

Shared test fixtures for the engine suites: the design §6 default context, a qualified RSU lot, a payroll-taxed ESPP lot, a `simulatePlan` input builder, the rules resolver and year-lookup helpers. Test-only; no production module imports it.

- `CENTIME = 2`: the centime tolerance (H19).
- `CTX.yields` is copied from `RULES.yieldDefaults`, so no yield rate is hard-coded here (D15a).
