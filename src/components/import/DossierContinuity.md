# DossierContinuity.tsx

Z0 of the Import tab: the continuity panel that keeps the loaded dossier stated after a commit and across tab
switches (design-import-ux-redesign rev 2.1 §3 E). Rendered by `App.tsx` above `EtradeImportView`, only on the Import
tab; it has no session state of its own.

Counts come from the persisted dossier passed in (`lots`, `clientContext`): lots by kind, realized-gain years,
`distinctHypotheses` over the lot and year entries, the fiscal subset of those, and `nonSimulableLots(lots).length`.
`continuityOf` is the pure count source; the session gate object is never a source.

The `persisted` prop carries `DOSSIER_PERSISTED` from `usePortfolio`: it selects the session-only or on-device French
statement. The `report` prop is the App-owned `ImportSummary` of the last commit: with added lots it states the §4
count sentence plus the rev-1 detail line (sales, years, skipped years, dropped lines, skipped lot ids); the skipped-only
sentence « Aucun lot ajouté : identifiant(s) déjà présent(s). » appears only when that commit skipped ids. French copy
is verbatim from §4 of the design.

With a loaded dossier the panel renders one merged paragraph carrying both caveats: a new import does not replace a lot
already present (§3 E) and the manual answers are not conserved, so a new import asks for them again. « Voir le diagnostic »
is a button (no href, since the Diagnostic section has no id) that calls `onDiagnostic` (the App's tab setter) without
changing `location`. Tests: `DossierContinuity.test.tsx`.
