# config.test.ts

Contract tests for the config layer (design §5.1 and §4.2–4.3).

- `parseTaxRules`: the bundled ruleset parses; out-of-range rates, non-increasing brackets, two open-ended brackets, non-increasing CEHR thresholds, unknown keys, bad enums, missing keys, duplicate hypothesis ids and invalid ISO dates are rejected with their JSON path.
- `applyRuleOverrides`: scalar override; patch by id; unknown id rejected; `replaceAll` valid and invalid order; unknown key rejected; `schemaVersion` and `taxYear` refused; a `__proto__` key refused explicitly; the base object is never mutated.
- `rulesForYear`: exact year, later year (frozen), earlier year (`noRulesForYear`), several rulesets, empty list.
