# ContextForm.tsx

Form for the client context: filing status, household parts (step from `RULES.incomeTax.partStep`),
gross income, wealth outside employer stock, expected stock growth, the three reinvestment yields,
and the flag « revenu brut hors rabais ESPP ».

- Percent fields are typed as percents and stored as ratios (4 -> 0.04). Yields default from the rules file.
- Validation through `validationError`, with the EUR lots (converted views only; `Diagnostic` passes them), on submit. Excluded and pending dossier lots are counted under the submit button: « N lot(s) non converti(s) (M en attente, K exclus), non vérifiés par le moteur » (prop `unverified`). Each error sits under its field; never coerced to zero.
- Field hints that quote numbers use `Amount`. Submit-time validation is the same RULE-DEVIATION as LotForm (UX §8).
- The form is remounted when the context changes (the parent keys it), so a loaded demo refreshes the fields.
- `realizedGains` (array, one entry per past sale year, Q3) and `capitalGainsOptionByYear` (sparse, B4) are not in the form; they are kept from the current context.

attempt 9.6: optional props `regimeYears` (one PFU/BAREME select per year, written to `capitalGainsOptionByYear`) and `hideEsppFlag`. Diagnostic passes neither: its form is unchanged.

attempt 9.7: optional prop `esppExcludedFromGrossIncome` (the import's derived flag) replaces the form's own flag in the saved context; without it (Diagnostic) the form's flag is kept.
