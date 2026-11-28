# cession.ts

D19 cession regime for employee shares (RSU/ESPP), design §3 and §4, hypotheses H20-H29. Pure functions, no rate constant.

- `financialPerformanceOf(lot)`: explicit `financialPerformance`, else the acquisition gain of the whole lot (RSU vest x shares; ESPP discount x shares) (H20).
- `holdingExceeds(availableFromDate, saleDate, years)`: true when the sale is strictly after the anniversary. A 29 February anniversary falls on 28 February in non-leap years (H22, doc convention, to validate). `years` is used as an integer.
- `performanceBudgetLeft(lot, consumedInHorizon, rules)`: `multiple x performance x (shares - soldShares)/shares - performanceBudgetConsumed - consumedInHorizon`, never negative (H26, H29).
- `cessionRegimeOf(lot, sale, cessionGain, budgetLeft, rules)`: one sale. Legacy (sale year < `applicableFromYear`) -> `legacyGain` (any sign, H21). Loss -> `lossAmount`. Exception (`lossRiskAbsent` and held more than `riskLossHoldingYears`) -> whole gain PFU, budget untouched (H22). Else PFU up to the budget, rest salary (H26).
- `netCessionLoss(salarySum, pfuSum, lossSum)`: year-level netting, salary part first, then PFU part, residual to `unusedLoss` (H25).
- `routeCessions(input, resolve)`: routes every sale in saleDate order (budget consumed across years), using the rules of the sale year, and returns the per-year sums (`YearCession`).
