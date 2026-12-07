# project.ts

Projection of one strategy (runway design §3.2, §3.4, §8.1).

- `messageOf(error)`, `fatalMessage(lots, params, rules, ctx)` and `engineSales(tranches, lots, params, ctx)` are exported for the optimizer (optimizer design §6.3); same implementations, no behavior change.
- `projectStrategy(lots, params, rules, ctx, strategy, resolveRules, cadence)`: returns a `StrategyResult` or a `RunwayError`.
  1. FATAL first (R12): session parameters and the target (`checkRunwayParams`, `checkTargetAgainstRules`), then `validationError` on the dossier lots. A FATAL result runs no projection.
  2. Refresh lots of the window (`refreshLots`), then the schedule on the LEDGER (`buildSchedule`).
  3. `simulatePlan` on ENGINE copies: the stored lots keep their original `soldShares`; the tranches are the sales, priced at `currentPricePerShare x priceFactor(sale year)` (H31). A throw from the engine becomes a `RunwayError`.
  4. Rows: years `start .. start + horizon - 1`. Computed (engine rows, `YearTaxResult` plus `d19YearDisplay`) up to `rowSet.to = min(horizon end, engine span end)`; stock-only beyond (R11). `NEVER` calls `computeYear`.
- Engine span: the years of the `simulatePlan` output (`horizonOf` is private to the engine and is not exported; its values are the plan's first and last years).
- `pendingCsgCarry`: when the N+1 row lies outside the row set, the tax of that row (signed; the N+1 row holds no sale, so its tax is the deduction). Zero otherwise (R-f). ASSUMPTION (dossier-level): the amount is exact only when the N+1 row carries no CEHR (first single band 250 000 / couple 500 000) and no non-qualified vest or ESPP payroll income. Revisit if wave 3 shows a contamination case.
- `blockedStock` and `heldQualifiedEnd`: LEDGER arithmetic over the qualified RSU lots (`heldAtYearEnd`); `blockedStock` values the sellable ones (`availableFromDate` up to the year end) on the price path.
- `tmi` = `marginalRate(householdTaxableBase / householdParts, scalePerPart)` of the year's frozen-or-current rules.
- Aggregates over computed rows only: `totalTaxHorizon`, `blockedYears`, `overshootYears` (overshoot above 0.005), `maxTmi`, `computedYears`.
- `rowOf` maps the detail figures `ir`, `ps`, `activityLevies`, `cehr`, `netProceeds` from `YearTaxResult` (design §3.1, §7.2 item 8); they are null on stock-only rows.
- Not carried in `StrategyResult`: the refresh rounding flag (`grantsRoundedToZero`, RW-7). It is read from `refreshLots` directly.
