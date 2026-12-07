# search.test.ts

The oracles of the search layer (optimizer design §10), on the RW-1 fixture (E = 2035) unless noted. Fixtures: `dossierRsu`/`dossierEspp` engine copies, `rwParams()`/`rwCtx()`, `RULES` and `resolve` from the engine fixtures.

- `gridSteps` (§4.1, F-2): the 9-step default grid; the `palier` step omitted when `maxYearShare` is null; rejects an empty or invalid grid (R5).
- `perTypeCandidateDates` (§4.2, OPT-9c clamp): nothing before the session year; `firstDayAfter` included when in range (2028-03-02 for a 2026-03-01 sellable lot, 2 years); the deduplicated boundary case.
- `palierViolation` (OPT-4, rolling basis, D-4): 500 sh in 2026 then 375 sh in 2027 feasible; 1 500 sh in 2026 not; 376 in 2027 after 500 in 2026 not; a fresh vest-year lot is in neither `S_2027` nor the 2027 numerator (F-3); the PALIER step sells exactly `⌊0.25·S_y⌋` (500 in 2026, 375 in 2027).
- `guardrailViolation` (OPT-11): flags the CEHR row with its year and label; flags a TMI above the 0.41 ceiling; returns null when nothing binds.
- `filterViolation` (§3.3): earliest year wins, CEHR before TMI at the same year.
- `descendFrom` (§5.3, OPT-7/OPT-8): each accepted move strictly increases W (trace via `onMove`) and the result's W ≥ the seed's W; the budget stop keeps the best-so-far, reports `evaluations ≤ 5`, stops with `budget`; infeasible alternatives are skipped when choosing moves.
- `descendFrom` with per-type coordinates (§4.2, §5.3, D-5), on two ESPP lots with `esppExcludedFromGrossIncome: true`: an accepted per-type move is traced by `onMove` and the plan carries the mapped date; a lot sellable before the session yields no candidate date before 2026 (in `perTypeCandidateDates` and in every descent candidate); a per-type whole-lot sale counts in the year's palier numerator and is labelled « hors palier : année 2026 »; the coordinate order is pace years ascending (2026–2030) then per-type lots by id (E0 then E1), observed through the `isFeasible` hook which sees rejected alternatives too.
- S1 seed selection (§5.2): target 100 000 makes the largest uniform pace (1.5) infeasible and 0.25 the chosen seed; `evaluationsTotal` = 16 proves six steps were tried (one evaluation each); a descending-grid descent from that seed tries 1.5, 1.25 then 1 first, and `onMove` fires exactly on the first feasible one.
- Palier oracle boundaries (§3.4): a sale at ⌊0.25·2 000⌋ + 1e-6 passes, +2e-6 and +1 sh fail; with two violating years the palier label names the earlier (2026).
- F-7 guardrail rows (§3.3): with `annualGrossIncome` 200 000 a no-sale plan has zero CEHR on every row ≤ E while the E+1 liquidation carries 11 500 of CEHR, so `guardrailViolation` over [start, E] is null.
- `perTypeLotsOf` (§4.2): per-type lots only, sorted by id.
- The run-level oracles (OPT-6, OPT-13, OPT-19, failure classes F1–F5) live in `optimize.test.ts`; the metric oracles (OPT-1, OPT-2, OPT-15 …) live in `objective.test.ts`.
