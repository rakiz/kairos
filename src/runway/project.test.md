# project.test.ts

Runway design §9 cases through the projection path (`projectStrategy`), hand values and engine values:

- RW-8, RW-9 (regular tax and TMI; the component figures ir / ps / cehr / netProceeds of the row, 59 019.85 / 55 800.00 / 3 300.00 / 181 880.15 and 12 954.53 / 18 600.00), RW-3 (no overshoot), RW-2 D8 halves (118 119.85 / 187 519.85, capConsumed 300 000 both), RW-10 (B1 overshoot year), RW-14 (prior realised gain), RW-4 / RW-5 (blocked stock 400 000 x3, 100 000, 0; blockedYears 4; residual 0; heldQualifiedEnd).
- RW-1 (totalTaxHorizon 148 654.38 over 2026-2028), RW-22 (span 2026-2031, stock-only rows 2032-2035), RW-25 (horizon 2: totalTaxHorizon 149 674.38; pendingCsgCarry -1 020.00).
- RW-26 (annualGrossIncome -1 FATAL; 0 runs).
- RW-21 (window profile 475 200, span end 2036, 10 computed rows), RW-24 (modelled 2027-2030, unmodelled from 2031), RW-32 (136 shares at growth 5 %).
- RW-29 flag-set agreement (lossRiskAbsent true, the engine agreement holds).
- ESPP per-type row carries the engine's tax.
