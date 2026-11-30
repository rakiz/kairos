# params.ts

Session parameter helpers of the runway module.

- `sessionYear(params)`: the first simulated year, the year of `sessionDayIso`.
- `checkRunwayParams(params)`: boundary check (R5). Throws `Error` on the first violation: ISO session day, horizon integer 1..15, wait integer 0..horizonYears-1 (§3.1), target finite > 0, grant value finite >= 0. The reference price must be finite > 0 only when the annual grant value is > 0 (a zero-refresh session never reads it).
- `checkTargetAgainstRules(params, rules)`: the target must not exceed `legalThreshold` (D3).
- `priceFactor(params, ctx, year)`: `(1 + g)^(year - sessionYear)` with `g = expectedStockGrowthPct`, a fraction (H31).

Tests: `params.test.ts`.
