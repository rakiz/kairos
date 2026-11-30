# config.test.ts

Contract tests for the config layer (design §5.1 and §4.2–4.3).

- `parseTaxRules`: the bundled ruleset parses (46 pending hypotheses, H1-H29 and H30-H44 with H31-FX, H36a/b and the withdrawn H43); out-of-range rates, non-increasing brackets, two open-ended brackets, non-increasing CEHR thresholds, unknown keys, bad enums, missing keys, duplicate hypothesis ids and invalid ISO dates are rejected with their JSON path.
- `cessionRegime` (attempt 5.13): the block is parsed; a non-integer `applicableFromYear`, a negative `performanceMultiple`, a zero `riskLossHoldingYears` and an unknown key are rejected.
- `applyRuleOverrides`: scalar override; patch by id; unknown id rejected; `replaceAll` valid and invalid order; unknown key rejected; `schemaVersion` and `taxYear` refused; a `__proto__` key refused explicitly; the base object is never mutated.
- `rulesForYear`: exact year, later year (frozen), earlier year (`noRulesForYear`), several rulesets, empty list.
