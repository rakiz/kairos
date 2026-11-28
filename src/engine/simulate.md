# simulate.ts

Multi-year composition: `simulatePlan(input, resolveRules)`.

- Horizon: from the first event year to the year after the last one (the N+1 CSG deduction needs that year).
- Validates the input once against the first year's rules (`engine/validate.ts`).
- For each year: resolves rules, builds `YearFacts` (sales, vest income, same-year netting), computes both regimes, and carries the CSG deduction of the selected regime to the next year.
- Output is rounded to the centime (`roundCentime`, H19). The carry chain uses the unrounded value.
- `pendingCsgCarry` is set on the last year only.
