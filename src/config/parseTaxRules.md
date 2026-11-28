# parseTaxRules.ts

`parseTaxRules(data: unknown): TaxRules` validates the raw JSON section by section
(design §5.1) and returns a typed object, or throws `TaxRulesError` with the failing path.
Nothing partial is returned.

- Every object is strict: an unknown key anywhere is an error.
- Rates are in [0, 1]; EUR amounts are finite and >= 0; `schemaVersion` must equal 1; `taxYear` is an integer.
- Collections are parsed by `parseCollections.ts`.

`pedagogy` (attempt 5.5): `{ concentrationAlertRatio }`, a rate in [0, 1], read by the Diagnostic callout
through `engine/portfolio.ts` (`isConcentrationAlert`). Editorial, not a tax parameter. Strict like every object.
