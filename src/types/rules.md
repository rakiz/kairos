# rules.ts

Types mirroring `config/tax-rules-2026.json` one-to-one, plus the override shapes.

- `TaxRules` is the validated form of a ruleset. Only `parseTaxRules` (config) produces it.
- `CessionRegime` (D19): `applicableFromYear`, `performanceMultiple`, `riskLossHoldingYears`, and `salaryPart` (the levy rates of the salary part, H24).
- `RuleOverrides` is a recursive partial. An array of `{id}` objects takes `CollectionOverride`: a patch array merges by id, `{ replaceAll }` swaps the collection.
- `DeepPartial<T>` is exported as the design §1 contract. `RuleOverrides` does not use it: a whole-array partial cannot express a collection patch, which needs `CollectionOverride`.
- `EffectiveRules` carries the overridden rules and the dotted paths that changed.
- Runtime rejection of `schemaVersion` / `taxYear` overrides is the config layer's job; the types only describe the shape.

`pedagogy` (attempt 5.5): editorial reading thresholds, `{ concentrationAlertRatio: number }`. Added
additively to `TaxRules` so that `parseTaxRules` can return it; not a tax parameter.

- `RefreshCadence` and `RunwayDefaults` (runway design §8.3). `TaxRules.runwayDefaults` is optional: absent in the parsed object when the JSON key is absent.
- `OptimizerDefaults` (optimizer design §8.1, DV-1). `TaxRules.optimizerDefaults` is optional: absent in the parsed object when the JSON key is absent. `paceSteps` strictly increasing and containing 1; `maxPasses` / `maxEvaluationsPerSeed` integers ≥ 1; `tmiCeilingDefault` in (0, 1) or null; `maxYearShareDefault` in (0, 1] or null; `terminalValuationDefault` `netLiquidation` | `grossResidual`.
