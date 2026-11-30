# UsdFigure.tsx

One displayed USD amount of the import preview, converted at display time through `convertAmount` and `lookupFxRate` (`src/fx/`). Converted: the EUR figure, the imported USD amount kept as a secondary note (the preview is a verification table, R17), and `rateLegend`: requested vs effective date, provisional state, and a manual rate that is never called BCE. Pending or excluded: the gross USD amount with its reason; a missing rate is never a 0.
`UsdProposal` renders a proposed price (manual-required cell) as the raw USD amount with "proposition non validée : le taux sera pris à la validation"; it never shows an EUR figure.
Tests: `LotsTable.test.tsx`.
