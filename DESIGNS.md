# DESIGNS

<!-- Archive of designs as actually implemented — one section per completed
     task, newest first (same convention as CHANGELOG). Non-normative
     history: SPEC.md owns the current decisions; this file never becomes a
     second progress tracker or roadmap. Written at task completion, before
     the INPROGRESS reset (dev-workflow skill §1). Active only when
     workflow.designs of dev-workflow.json points to this file. -->

<!-- Entry template (copy per completed task, fill, uncomment):

## <Task name> - <YYYY-MM-DD>

- **Reference**: the matching TODO.md task/phase
- **Design as implemented**: ...
- **Acceptance criteria**: ...
- **Direction changes**: planned X → done Y, why
- **Rejected alternatives**: ...
- **SPEC pointers**: sections referenced, not duplicated

-->

## Phase 1: tax engine + deployable shell - 2026-11-28

- **Reference**: TODO.md Phase 1 (2 waves: fast scaffold / rigorous engine)
- **Design as implemented**: `docs/design-tax-engine.md` (422 l.) — engine contract transcribed from SPEC.md decisions D1-D15, extended in flight by D16 (vest income and ESPP discount computed on remaining shares `shares - soldShares`; pre-horizon sales already taxed). Pure functions, zero rate constants (D15b): the only JSON import is `config/rulesets.ts`; rules and overrides flow through `parseTaxRules` (strict path errors) -> `applyRuleOverrides` (revalidated; `__proto__`-class keys rejected) -> `resolveRules`/`rulesForYear` (3-level, never throws for past years). Output contract `YearTaxResult` carries `rulesTaxYear`/`frozenAssumption`/`noRulesForYear`/`referenceIncome`/`csgDeductibleCarry`.
- **Acceptance criteria**: `npm run build` 0 warnings; 86 tests green (reference cases T1-T13 exact to the centime, validation contracts, D1 sequential cap consumption locked by a red/green-proven regression test); companions complete; no new dependency; UI untouched (6 wave-1 tests green).
- **Direction changes**: deep (opus) review gate forced 3 fiscal-semantic corrections (CSG deductible in N+1 bar\`eme-only; CEHR on RFR; PS on qualified gross base, parameterized `socialLevies.qualifiedBase`); `computeYear` takes `ResolvedYearRules` (RULE-DEVIATION on `year.ts:154`, design §3 vs §4.4 inconsistency resolved in favor of §4.4).
- **Rejected alternatives**: pointer-path overrides (fragile, not D15c-complete); stored `flatTax.totalRate` (derived instead); max() quotient-familial branch (approximation replaced by documented H14 uniform division); strong-rung big-bang implementation (3 empty returns -> sliced execution-first dispatches).
- **SPEC pointers**: SPEC.md Constraints, D1-D16; BOFiP hypotheses live in `tax-rules-2026.json` `hypotheses[]` (H1-H19, status pending).
