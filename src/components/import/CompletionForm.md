# CompletionForm.tsx

The completion's closed zones in rev 2.1 §3 A order: `QualificationPanel` and `LotCorrections` and `YearsAndSales` (Z3),
`ChecksReport` rejects (Z4), then `OptionalFields` (`zone-optional`) and `ContextSection` (`zone-context`) as Z6. The
read zone (Z5, `zone-read`) is the closed disclosure above the completion in `ReadFieldsZone`; the gate (Z2,
`zone-commit`) is above this form in `ImportCompletion`. All Z3-Z6 disclosures are closed on first render (AC16).
`regimeYearsOf` is unchanged. The first defaulted grant is passed to `QualificationPanel` as the `field-isQualified-<grant>`
link target. Z3's named empty state (rev 2.1 §3 A): with neither a lot nor a past-sale year — and no residual-sale row
to render (a `residualSalePrice` hypothesis, an unpriced sale or a typed residual price, any of which a `field-sale-*`
gate link targets) — the three correction zones are replaced by « Aucun lot ni année à corriger. »; Z4 and Z6 remain.
