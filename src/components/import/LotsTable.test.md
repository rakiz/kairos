# LotsTable.test.tsx

Tests of the import preview's FX boundary (design-fx-rates.md §8.10, task 14).

- The requests are exactly the displayed cell pairs (RSU vest, RSU current at today, ESPP purchase date), asserted as the sorted list of GETs `CUR|date`; a null value requests nothing; a future date is excluded with its reason and requested never.
- Converted cells show the EUR figure and the rate legend; pending shows the gross USD amount and "conversion en attente".
- The guard sentence « non simulable tant que non convertie au dossier », the FX-at-add note and the
  « simulation non branchée » note are present, and the USD lot is named.
- The boundary is checked by `src/io/` having no `src/fx` import and `assemble.ts` taking no FX parameter
  (this file, by reading the `src/io/` sources as raw text).
