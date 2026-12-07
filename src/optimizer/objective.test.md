# objective.test.ts

Wave O1 part C: the oracles of the optimizer pure core (optimizer design §10), on the RW-1 fixture (E = 2035) unless noted.

- OPT-1 (pure): `wMetric` arithmetic at r = 0 / 0.05; the E+1 row enters with exponent −1.
- OPT-2 (regression): the RW-1 "regular" plan (pace 1 in 2026 and 2027 → 1 500 sh 2026-11-30, 500 sh 2027; no residual, no scoring sale); Σ totalTax over RS = 148 654.38.
- OPT-5 (R-7 boundary): the ESPP exception route — sale 2028-03-01 keeps the anniversary (salary G), sale 2028-03-02 crosses it (PFU). The lot's ESPP discount is taxed via payroll, so the context passes `esppExcludedFromGrossIncome: true` (the validate.ts invariant).
- OPT-14 (R-8): leap boundary of `firstDayAfter` / `holdingExceeds` (2028-02-29 sellable, 2 years → first day after 2030-03-01).
- OPT-15 (R-4, §3.1 (i)-(ii)): RS = engine rows ∩ [start, E+2]; per-candidate values are the engine's own (no rescaling); W equals the `simulatePlan` sum over RS; absent rows contribute 0 under P1 (checked on this fixture).
- OPT-18 (rev 4, §3.1 terminal valuation, g pinned at 0.07): (a) one scoring sale of 500 sh on 2036-01-01 at 200 × 1.07^10; (b) the scoring sale is not a plan sale — rows ≤ E are compared with a zero-fill for years absent from one candidate's span (lemma §3.1 (ii)(c)), not row-set identity; (c) RS = 2026-2037 (12 rows); (d) W equals the engine sum with the 2036 row at exponent −1; (e) engine ordering pinned to the wave-S reference values (report §6, centime precision, in addition to the ordering assertions): r = 0.05 hold 411 800.66 > sell 409 430.02; r = 0.10 hold 554 819.51 < sell 558 132.30 — matches report §6 / §3.6; the sell-at-E candidate is the 2026 tranche plus 500 sh on 2035-01-01, residual 0, no liquidation; (f) a lot sellable after 2035-12-31 is not liquidated and is flagged; anti-regression: the all-by-2027 candidate has no scoring sale and RS = 2026-2028.
- OPT-16 (U2a): U = sellable-by-E shares at the session day; conversion = sold / U; residual and de-concentration formulas on the RW-1 fixture (the 1 500-sh candidate: conversion 0.75, residual 500 sh).
