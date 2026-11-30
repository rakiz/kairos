# LotTable.test.tsx

B5 rendering (attempt 9.4): a lot whose id is in `importedIds` shows "lot importé — lecture seule" in place of the edit
action; a manual lot keeps "Modifier"; deletion stays available for both. The test passes a `reported` Map prop: each
lot is its own converted view (status "converted", `original: null` — EUR lots need no rate, FX §4.4). The rendered EUR
figure, the « au taux BCE du … » note and the acquisition basis are asserted in `Diagnostic.test.tsx`, not here.

A7 (attempt 13.1/13.2): a lot's persisted `hypotheses` render one line each, labelled by kind (« proposée » / « hypothèse »), « fiscale » only for a fiscal entry; a lot without entries shows none. Asserted in `LotTable.test.tsx` (the A7 test and the non-fiscal case).
