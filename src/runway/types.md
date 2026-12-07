# types.ts

Pure types of the runway module (runway design §3.1, wave 1 subset).

- `Ordering` (`fifo` | `lowAcquisitionFirst`): orders only the lots that share a sale date (D8).
- `Strategy` (`regular` | `waitLiquidateAll` | `waitThenCapped`): regular sells from the sellable date under the cap; B1 sells at the anchor with the cap ignored; B2 waits to the anchor, then applies the cap.
- `RefreshInput`: the annual grant value (EUR of vest value, 0 = none) and the reference price (H42).
- `RunwayParams`: target, ordering, refresh input, horizon (1..15), wait (per tranche), session day.
- `EngineLot`: the lot as the engine receives it (dossier stored lot or refresh tranche), with its origin.
- `LedgerEntry`: display-only holdings of a lot, projected sales per year.
- `SaleTranche`: one projected sale with its reason (`perTypePolicy`, `waiting`, `refreshWindow`, `cap`, `sellable`, `optimized`). `optimized` marks an optimizer candidate's tranche (R-11); Runway strategies never emit it.
- `PlanVector`: the optimizer's decision vector passed as `buildSchedule`'s optional `plan` (optimizer design §4, §6.2) — `paceByYear` (one value per horizon year: a non-negative euro-room multiplier of the target, `"all"`, or `"palier"`), `perTypeSaleDate` (one ISO date or `null` per per-type lot), `maxYearShare` (the palier fraction in (0, 1], required when any pace is `"palier"`).
- `StrategyCalendar`, `RefreshPlan`: outputs of `buildSchedule` and `refreshLots`.
- `StrategyYear` carries the per-row detail figures `ir`, `ps`, `activityLevies`, `cehr`, `netProceeds` (YearTaxResult, design §7.2 item 8); null on stock-only rows.
- `D19YearDisplay`, `StrategyYear`, `StrategyResult`: the outputs of `d19YearDisplay` and `projectStrategy` (runway design §3.1), wave 2.
- `RunwayError`: a FATAL result (no projection, message from the engine); `isRunwayError` tells it from a `StrategyResult`.
