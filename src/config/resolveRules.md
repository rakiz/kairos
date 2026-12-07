# resolveRules.ts

- `applyRuleOverrides(base, overrides)`: deep-merges a `RuleOverrides` patch into a copy of `base`.
  A null or non-object patch is refused with a `TaxRulesError`.
  Objects merge key by key, scalars replace, arrays of `{id}` merge by id (unknown id = error) or are swapped by `replaceAll`.
  `schemaVersion` and `taxYear` are refused. Keys `__proto__`, `constructor` and `prototype` are refused explicitly with a `TaxRulesError`.
  The result is re-validated by `parseTaxRules`; `base` is never mutated.
- `rulesForYear(rulesets, year)`: the exact year if present; otherwise the latest ruleset at or before it, flagged `frozenAssumption`;
  otherwise the latest available, flagged `frozenAssumption` and `noRulesForYear`. An empty list throws `TaxRulesError`.

- `runwayDefaultsOf(rules)`: the ruleset block when present, else `BUILTIN_RUNWAY_DEFAULTS` (`parseTaxRules.ts`).
- `optimizerDefaultsOf(rules)`: the ruleset block when present, else `BUILTIN_OPTIMIZER_DEFAULTS` (`parseTaxRules.ts`). A present block is merged key by key with the built-in copy at parse time.
