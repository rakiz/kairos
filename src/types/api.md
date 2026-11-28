# api.ts

Types for the engine boundary: simulation input, resolved rules, intermediate
sale/vest/cession aggregates, the per-year facts and the per-year result.

- `SimulationInput.horizonStartYear`: first simulated year (B1/B3). Sales before it are rejected.
- `SaleEvent.shares` is finite > 0 and may be fractional (Q7); lot shares stay integers.
- `CessionSplit` (one sale) and `YearCession` (one year, before netting) carry the D19 split (design §3.2).
- `YearFacts` holds aggregates only; `computeYear` consumes it.
- `YearTaxResult` is the single result of a year (Q1); `YearPlanResult` = `{ year, result, pendingCsgCarry }`. The option applies to `pfuEligibleGain` only (B4), so there is no per-regime pair.
- `SaleAllocation` (qualified sales of a year) and `VestIncome` are intermediate shapes.
- `RulesResolver` maps a year to its resolved rules (see `config/resolveRules`).
