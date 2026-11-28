# fields.ts

Runtime validation primitives for the config layer, plus `TaxRulesError`.

- `TaxRulesError(path, reason)` carries the JSON path (e.g. `incomeTax.scalePerPart[2].upTo`); the only class in the config layer.
- `asObject` rejects unknown keys; `required` rejects missing keys; the `as*` helpers check type and range and throw `TaxRulesError`.
- `asIsoDate` wraps the shared ISO guard (`util/guards.ts`) with a `TaxRulesError`.
- `assertUniqueIds` enforces unique `id`s within a collection.
