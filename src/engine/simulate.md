# simulate.ts

Multi-year composition: `simulatePlan(input, resolveRules)`.

- Horizon (attempt 5.13): from `input.horizonStartYear` to the year after the last event (the N+1 CSG deduction needs that year). Events are lot acquisition years and sale years; a lot acquired before the horizon does not move the start. No lot and no sale = empty plan.
- Validates the input once against the start year's rules (`engine/validate.ts`).
- D19 routing once for the whole input in saleDate order (`routeCessions`, `engine/cession.ts`), so the performance budget is consumed across years (H26).
- For each year: resolves rules, builds `YearFacts` (qualified sales, acquisition-year income, D19 year sums netted with `netCessionLoss`, legacy net), computes ONE result (`computeYear`, Q1), carries the CSG deduction to the next year.
- Output is rounded to the centime (`roundCentime`, H19). The carry chain uses the unrounded value.
- `pendingCsgCarry` is set on the last year only.
