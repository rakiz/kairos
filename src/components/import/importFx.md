# importFx.ts

Pure pair builder of the import preview (FX design §6 Deliverable 3, points 1-2). `importPairs(result, todayIso)` returns the `(USD, date)` pairs of the cells `LotsTable` displays: RSU vest price at the vest date, RSU current price at `todayIso`, ESPP market value at the purchase date. A null `Tracked` value yields no pair. `offeringStartFmv` and the D19 budget are not listed (not displayed).
`IMPORT_CURRENCY` is `"USD"`: every imported lot is USD (Q5).
Tests: `LotsTable.test.tsx` (the exact request list, ESPP pair included).
