# compare.ts

Comparison of the three strategies (runway design §3.2).

- `STRATEGIES`: regular, waitLiquidateAll (B1), waitThenCapped (B2), in the UI order.
- `compareStrategies(lots, params, rules, ctx, resolveRules, cadence)`: one `projectStrategy` per strategy; a FATAL input gives the same error for each.
