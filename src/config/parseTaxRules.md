# parseTaxRules.ts

`parseTaxRules(data: unknown): TaxRules` validates the raw JSON section by section
(design §5.1) and returns a typed object, or throws `TaxRulesError` with the failing path.
Nothing partial is returned.

- Every object is strict: an unknown key anywhere is an error (`cessionRegime.extra` for an unknown key in that block).
- Rates are in [0, 1]; EUR amounts are finite and >= 0; `schemaVersion` must equal 1; `taxYear` is an integer.
- `cessionRegime` (D19, attempt 5.13): `applicableFromYear` integer; `performanceMultiple` finite >= 0; `riskLossHoldingYears` finite > 0; `salaryPart` rates in [0, 1].
- Collections are parsed by `parseCollections.ts`.

`pedagogy` (attempt 5.5): `{ concentrationAlertRatio }`, a rate in [0, 1], read by the Diagnostic callout
through `engine/portfolio.ts` (`isConcentrationAlert`). Editorial, not a tax parameter. Strict like every object.

- `runwayDefaults` (runway design §8.3): OPTIONAL block, `{ horizonYears, waitYears, refreshCadence }`. Absent key: `runwayDefaults` stays undefined (`resolveRules.ts` `runwayDefaultsOf` returns the built-in copy `BUILTIN_RUNWAY_DEFAULTS`). Present key: parsed key by key, a missing key takes its built-in value. Unknown key at any level is a `TaxRulesError`. `refreshCadence` (`grantMonthDay` "MM-DD", `cliffMonths`, `cliffFraction` in (0, 1), `quarterlyTranches` 1..60, `quarterlyMonths`, `sellableDays` integer 0..366); the quarterly fraction is derived, not stored. `grantMonthDay` rejects `02-29` (not a date in every year, D3). `schemaVersion` stays 1 (D15 deviation).
- `optimizerDefaults` (optimizer design §8.1, DV-1): OPTIONAL block, `{ paceSteps, maxPasses, maxEvaluationsPerSeed, avoidCehrDefault, tmiCeilingDefault, maxYearShareDefault, terminalValuationDefault }`. Absent key: `optimizerDefaults` stays undefined (`resolveRules.ts` `optimizerDefaultsOf` returns the built-in copy `BUILTIN_OPTIMIZER_DEFAULTS`). Present key: parsed key by key, a missing key takes its built-in value. Unknown key or non-object block is a `TaxRulesError`. `paceSteps`: non-empty, all entries ≥ 0 finite, strictly increasing, must contain 1. `maxPasses` / `maxEvaluationsPerSeed`: integer ≥ 1. `tmiCeilingDefault`: null or a number in (0, 1); `maxYearShareDefault`: null or a number in (0, 1]. `terminalValuationDefault`: `netLiquidation` or `grossResidual`. `schemaVersion` stays 1 (DV-1).
