# LotTable.test.tsx

B5 rendering (attempt 9.4): a lot whose id is in `importedIds` shows "lot importé — lecture seule" in place of the edit
action; a manual lot keeps "Modifier"; deletion stays available for both. The test passes a `reported` Map prop: each
lot is its own converted view (status "converted", `original: null` — EUR lots need no rate, FX §4.4). The rendered EUR
figure, the « au taux BCE du … » note and the acquisition basis are asserted in `Diagnostic.test.tsx`, not here.
