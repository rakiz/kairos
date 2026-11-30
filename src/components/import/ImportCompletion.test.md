# ImportCompletion.test.tsx

Component tests of the completion and commit (§7.4 items 7-8), on the clean dossier of the acceptance tests
(`io/__fixtures__/cleanDossier.ts`) wired to the real `usePortfolio` store.

- The commit gate: it opens with zero manual edits on the clean dossier, stays closed while a failing check is
  unacknowledged, and stays closed on a gap the files cannot fill (an ESPP purchase price), which it names.
- The defaults (design-import-completion-ux §4): a re-run that brings a new grant brings a default, not a block;
  the vest-price and the ESPP payroll proposals are already applied, and accepting or correcting them again changes
  nothing; a complete year stands at 0 capital gains and keeps the gate open.
- The incomplete year (R2-B4, §4 c3): the acknowledgement and the qualified gain are needed, and nothing else; the
  filled year lands in the store context with both values.
- The additive budget entry (D19) appears only on a lot with an unpriced part, labelled « (devise non vérifiée) ».
- The sellable summary: two per-kind lines on the clean dossier, « 1 lots RSU, vest + 365 jours (restriction du plan) »
  and « 1 lots ESPP, date d'achat (fenêtres non connues) », each linking to the lots zone.
- The happy path: the commit adds the three lots of the dossier, records their ids and lands the year at 0.
- The stale acknowledgement: a re-run that changes the numbers of a check re-asks.
- The summary links: the failing-check line (`#zone-commit`) disappears once acknowledged; the dropped-lines line and the
  zone badge carry the same count (a snapshot-grant conflict is in neither); one « Lots à corriger (n) » badge.
- A post-horizon sale with no account price: its price input exists, typing one clears its blocking entry, the gate opens.
- An import with no RSU grant renders no qualification zone.
The workbook-to-result path is covered by `etrade.test.ts` and `import/import.test.tsx`, not repeated here.
