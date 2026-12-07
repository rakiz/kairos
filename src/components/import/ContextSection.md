# ContextSection.tsx

Disclosure that holds the wave-2 `ContextForm` for the seven ClientContext fields (§7.2). Its validation is the
existing one (`validationError` over the candidate lots). The fields are required before simulation only: the commit
never waits for them. When the user has not saved them, the current dossier context is kept at commit.

attempt 9.6: adds the capital-gains regime per year (`regimeYears`: the past-sale years and the horizon year, PFU by default) through `ContextForm`; `esppExcludedFromGrossIncome` is derived and not asked here.

attempt 9.7: the context is validated ALONE (`lots={[]}`): the draft lots of the import are not part of this form's check. The import's derived ESPP flag is passed as `esppExcludedFromGrossIncome` (the form does not ask for it).

W3: the disclosure carries `id="zone-context"` so Z6's closed state is assertable (AC16); it is never open by default.
