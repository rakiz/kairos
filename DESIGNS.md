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

## Phase 2 wave 3: E*TRADE import (D12) - 2026-11-29

- **Reference**: TODO.md Phase 2, task "E*TRADE export import (D12)" — one wave, three slices, rigorous lane (new contract + fail-closed gates).
- **Design as implemented**: `docs/design-etrade-import.md` rev 3 (final 343 l.) — double design review (round 1: blocks B1–B8, majors M1–M7, minors m1–m8; round 2: R2-B1–R2-B7 + W1–W15 + I1–I3, all applied; seven §0 addenda as the slices exposed contract gaps). Zero-dependency XLSX reader (`src/io/xlsx.ts`: zip central-directory walk, `DecompressionStream("deflate-raw")`, CRC-32, DOCTYPE/ENTITY rejected before DOMParser, cell placement by `r` attribute, date serials with the 1900 leap bug, 20 MB caps compressed+inflated, zip64/encrypted refused); pure 5-view mapper (`src/io/etrade.ts`: header rows located by scanning, (sheet, record type) resolution case-insensitive, sales matched per (grant, date) GROUP sums 1e-6, residual taxonomy `derived-residual`/`unreconciled`/`manual-price`, canonical account price per content-signature snapshot, realizedGains per year with blocking incomplete years, lot-quantity rounding before commit, §5.6 reconciliation checks, `preHorizonSales` + `accountPricePerShare` exposed); recognition + ingest (`src/io/recognise.ts` file-level slot decision on the SET of sheet kinds, order-independent; `src/io/importInput.ts` roles/overrides/French copy); assembly (`src/io/assemble.ts`: Parsed→domain lots, D19 per-lot fields reusing the engine's `capitalGainOnSale`/`performanceBudgetLeft`/`cessionRegimeOf`, `performanceBudgetConsumed` derived + additive manual on unpriced parts); commit payload (`src/io/completion.ts`); UI (`src/components/import/`: per-view reports, m-selector column overrides, snapshot selector, per-field marks + source-on-focus, completion form with the blocking/optional field split, commit gate on acknowledged checks); store extensions (`commitImport` with id-collision skip, `importedIds` read-only lots — arb-B5, post-horizon sales); USD flag « non simulable tant que non converti » (arb-B6 — gate deferred to the first simulation trigger, Phase 3).
- **Acceptance criteria**: 362/362 tests (29 files; +205 vs the wave start; the integration test asserts the NINE real exports' classification structurally, runs locally, skipped in CI); build 0 warnings; zero new runtime dependency; companions complete; RULES deviations: R5 (`src/io/etrade.ts:8` — boundary assertions at the entry point only), R4 ×1 (`EtradeImportView` 77 l.), four PRE-EXISTING components grown past R4 by this wave, declared accepted (`App.tsx` 84 l., `ContextForm.tsx` 131 l., `Diagnostic.tsx` 179 l., `LotTable.tsx` 68 l.), UX §8 pre-existing marks (`LotForm`, `ContextForm`).
- **Direction changes**: arb-B5 (user): imported lots READ-ONLY in the CRUD — no `availableFromDate` field in LotForm (deferred); arb-B6 (user): USD importable/committable, simulation gate UI-only; arb-B7 (user): the round-2 review found a real client value in the committed doc — amended out of the unpushed commit (ex-24aad58 → 94a3ea1); arb-9.1a: `performanceBudgetConsumed` manual-blocking proposal REFUSED → `preHorizonSales` exposed and derived via engine reuse; arb-9.2a: the manual budget entry is ADDITIVE and the sale-order rebase per lot accepted; arb-9.5: incomplete years collect manual `qualifiedGain` AND `capitalGains` (the domain requires both finite — validate.ts:87-92); the real sample's Summary gain cell is EMPTY → the §5.6 gain control is skipped (asserted structurally).
- **Rejected alternatives**: SheetJS (runtime dependency — forbidden); per-line sale matching (fabricates unmatched events — R2-B2); benefit-type rows as a price source (2–4× off — R2-B1); pre-2025 column aliases (fail-loud kept — user decision); large-bang UI dispatches (two deliberate partial stops → the UI was split into bounded parts).
- **SPEC pointers**: SPEC.md D12, D16, D7, D10, D11, D19; hypotheses H20–H29 live in the engine ruleset.

## Phase 1: tax engine + deployable shell - 2026-11-28

- **Reference**: TODO.md Phase 1 (2 waves: fast scaffold / rigorous engine)
- **Design as implemented**: `docs/design-tax-engine.md` (422 l.) — engine contract transcribed from SPEC.md decisions D1-D15, extended in flight by D16 (vest income and ESPP discount computed on remaining shares `shares - soldShares`; pre-horizon sales already taxed). Pure functions, zero rate constants (D15b): the only JSON import is `config/rulesets.ts`; rules and overrides flow through `parseTaxRules` (strict path errors) -> `applyRuleOverrides` (revalidated; `__proto__`-class keys rejected) -> `resolveRules`/`rulesForYear` (3-level, never throws for past years). Output contract `YearTaxResult` carries `rulesTaxYear`/`frozenAssumption`/`noRulesForYear`/`referenceIncome`/`csgDeductibleCarry`.
- **Acceptance criteria**: `npm run build` 0 warnings; 86 tests green (reference cases T1-T13 exact to the centime, validation contracts, D1 sequential cap consumption locked by a red/green-proven regression test); companions complete; no new dependency; UI untouched (6 wave-1 tests green).
- **Direction changes**: deep (opus) review gate forced 3 fiscal-semantic corrections (CSG deductible in N+1 bar\`eme-only; CEHR on RFR; PS on qualified gross base, parameterized `socialLevies.qualifiedBase`); `computeYear` takes `ResolvedYearRules` (RULE-DEVIATION on `year.ts:154`, design §3 vs §4.4 inconsistency resolved in favor of §4.4).
- **Rejected alternatives**: pointer-path overrides (fragile, not D15c-complete); stored `flatTax.totalRate` (derived instead); max() quotient-familial branch (approximation replaced by documented H14 uniform division); strong-rung big-bang implementation (3 empty returns -> sliced execution-first dispatches).
- **SPEC pointers**: SPEC.md Constraints, D1-D16; BOFiP hypotheses live in `tax-rules-2026.json` `hypotheses[]` (H1-H19, status pending).
