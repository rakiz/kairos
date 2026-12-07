# DossierContinuity.test.tsx

Tests of Z0 (`DossierContinuity.tsx`, rev 2.1 §3 E), all values fabricated from the demo dossier and the clean
fixture's shape.

AC11: a harness commits fabricated lots through `usePortfolio`, then checks that the panel's hypothesis line equals
`distinctHypotheses` over the stored lots and realized-gain entries, before and after Z0 is unmounted and remounted
(the tab switch). The same group checks the RSU/ESPP/year sentence, the omitted hypothesis line for the demo dossier,
the `nonSimulableLots` USD sentence and the empty-dossier absence.

AC12-AC14: both persistence wordings are asserted by rendering the component with `persisted={false}` and then with
`persisted={true}`; the report sentences (added counts with skipped ids, the skipped-only copy, and no claim when a
commit adds nothing and skips no id) are checked; the single merged re-import paragraph appears with a loaded dossier;
the « Voir le diagnostic » button calls the App's tab setter without changing `location`.
