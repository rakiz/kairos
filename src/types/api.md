# api.ts

Types for the engine boundary: simulation input, resolved rules, intermediate
sale/vest aggregates, the per-year facts and the per-year results.

- `YearFacts` holds aggregates only; `computeYear` consumes it.
- `YearTaxResult` fields follow design §3; `YearPlanResult` pairs both regimes with the selected one.
- `SaleAllocation`, `QualifiedSplit` and `VestIncome` are intermediate shapes between `allocateSales` / vest aggregation and `YearFacts`.
- `RulesResolver` maps a year to its resolved rules (see `config/resolveRules`).
