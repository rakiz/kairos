# ContextForm.test.tsx

Component tests of `ContextForm` (attempt 9.7): the Diagnostic path (no import props) renders no regime field and keeps
the ESPP flag as a control; with `regimeYears` the form renders one PFU/BAREME select per year, saves the map (PFU by
default, the chosen value otherwise), and the import's derived `esppExcludedFromGrossIncome` overrides the form's flag.
Fabricated values only; the lot set is empty (the form validates the context alone here).
