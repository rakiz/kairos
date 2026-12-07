# search.ts

The deterministic coordinate descent on the plan family (optimizer design §5). Pure apart from the engine calls `evaluateCandidate` performs (one per evaluation, by intent) and the optional `onMove` trace hook used by tests. Feasibility is a filter, never tax math (§6.4).

- `W_TOLERANCE` (0.005): the strict improvement threshold of `applyBest`.
- `PaceStep`: `number | "palier" | "all"` — `number` = the euro room `p·target` per year, `"palier"` = the backlog step of §4.1 (legal only with a `maxYearShare`), `"all"` = the held pool.
- `gridSteps(paceSteps, maxYearShare)`: `paceSteps ∪ ({palier} when maxYearShare ≠ null) ∪ {all}` (§4.1). Throws on an empty or invalid grid (R5).
- `isQualifiedRsuLot`, `perTypeLotsOf` (§4.2): the qualified pace block vs the per-type lots (everything else), sorted by lot id.
- `perTypeCandidateDates` (§4.2): `saleDateIn` per in-range year clamped to the session year, plus `firstDayAfter(availableFromDate, riskLossHoldingYears)` when its year is in range, plus `null`. Deduplicated.
- `buildCandidate` (§6.2): builds through `buildSchedule` plan mode — never a copy of the scheduler. The strategy argument is ignored in plan mode (`"regular"` satisfies the signature).
- `guardrailViolation` (§3.3): reads the rows of `[start, E]` only; CEHR over 0.005 fails « éviter CEHR », a TMI above the ceiling fails; earliest year wins.
- `palierViolation` (§3.4, D-4/F-3): rolling basis — `S_y` = stock held at the start of `y`, sellable by 31 December `y`, from lots acquired before `y`; the numerator counts all sales in `y` from pre-existing lots. Fresh (vest-year) sales are in neither. Violation ⇒ a label, never an error.
- `filterViolation` (§3.3–§3.4): the active filter — earliest year wins, ties break palier before CEHR before TMI.
- `palierBindingYearsOf` (§3.4): carried years where the rolling cap binds, for the UI's per-plan line; it never changes `palierViolation`'s verdict.
- `freshSharesSoldByYearOf` (§3.4, R-20): carried `{year, shares}` of vest-year sales outside the cap, shown separately on screen.
- `maxTmiOf` (§3.3, §6.6): carried maximum row TMI over `[start, E]`, the same derivation as `guardrailViolation`, for the UI.
- `violationLabel` (§9.1): « hors garde-fous : {rule}, première année {y} » / « hors palier : année {y} ».
- `descendFrom` (§5.3): evaluates the seed first (counted), then each coordinate's alternatives in grid order; every accepted move strictly increases W; a hard counter (`maxEvaluationsPerSeed`) stops, never a wall-clock. `StopReason` = `converged` | `passes` | `budget`. Best-so-far per coordinate is kept when the budget cuts a coordinate short (OPT-7).
