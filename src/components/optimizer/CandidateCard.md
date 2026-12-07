# CandidateCard.tsx

One plan of one profile column (§9.3), with no rank number and no badge (R-18).

Shows the metric label with the profile yield, the discounted after-tax capital and its basis line, then: share sold, residual shares with their gross value, the MDB share of the position, the summed tax/CEHR of rows [start, E], and the maximal TMI read from the carried `RankedCandidate.tmiMax` (computed in `optimize.ts` with the same `marginalRate` derivation, §6.6). No fiscal derivation is left in the screen. The liquidation tax is deliberately excluded from the plan-only tax line and appears on the valuation line instead (F-7).

The CSG row line reads the carried `spanEnd` — the engine's span end, one year after the last acquisition, plan sale or scoring liquidation — and throws on a missing field rather than falling back to the last row. It prints that row's year and tax when the span end lies within E+2, and « hors horizon : ligne {année} non comptée » otherwise (N-4), so no line is hidden. The valuation line is absent when the sellable residual is zero or negative; the gross variant is labelled « valeur brute, pro-détention », and the net variant names the fictitious E+1 sale, its engine tax under the frozen rules year, both price and tax extrapolated (E+1 − session year) years beyond the session (H54), and, when non-zero, its CEHR (F-7).

Guardrails active for the run, the R-21 boundary, the carried years where the rolling cap binds (`palierBindingYears`), the carried fresh-share years (`freshSharesSoldByYear`, F-3), the infeasibility label (F3-bis) and the unsellable-share flag (F5) are printed next to the plan. A text button selects the plan for the detailed calendar (B4).
