# import.test.tsx

Component tests of the E*TRADE import view. TrackedCell marks (derived with source on focus, manual-required with
proposal, manual-optional, imported unmarked); HeaderMapping duplicate-column select writing the override record and
showing the §3 D proposal as visible « (proposée) — à vérifier » text until a manual pick replaces it;
SnapshotSelector choice and grant differences; ChecksReport verdict words, residual labels (incl. « prix de vente après horizon ») and rejected lot; the
per-field import of EtradeImportView (privacy notice once; G&L and benefit filled and reported; Z1 collapses the three
drops to « Fichiers : 2 reconnus. » once both are admitted and « Modifier les fichiers » re-opens them, restoring the
« Reconnu : Historique des avantages » status alongside the admitted count; a benefit file in
the G&L field rejected with the view it looks like and the gate kept; an unknown file with « Format non reconnu »; the
snapshot field admitting two holding files and one benefit-type cross-check, and capping a third holding file); and
the « cas type » action (empty dossier loads at once, filled dossier asks for confirmation and states the re-import
caveat: manual answers are not conserved and an existing lot is not replaced). The view is rendered with
a `fx` store whose fetch never settles. All workbooks are fabricated through the fixture writer, never `samples/`.
