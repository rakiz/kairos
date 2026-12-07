# ImportCompletion.test.tsx

Component tests of the completion and commit, on the clean dossier of the acceptance tests
(`io/__fixtures__/cleanDossier.ts`) wired to the real `usePortfolio` store.

- The gate: it opens with zero manual edits on the clean dossier; a failing check or a gap the files cannot fill
  keeps it closed, with the count in « Validation bloquée : n élément(s) à renseigner ou à confirmer. » and the
  gap named in its row; the failing-check acknowledgement re-asks when a re-run changes the numbers.
- Defaults: a new grant or an applied proposal stays in the À vérifier group and never blocks the commit.
- The incomplete year needs its acknowledgement and qualified gain, and both land in the store context.
- The additive budget entry appears only on a lot with an unpriced pre-horizon part.
- Z2 structure (AC1-AC7): the gate precedes the corrections and has no closed ancestor or `title`; blocking rows
  stay open; there are exactly two group headings, one count source and no colour token; the empty gate states both
  empty sentences.
- Zone links (M1): clicking a link opens every closed `<details>` ancestor, focuses and highlights the target with
  `outline-2 outline-ink`, scrolls with `behavior: "auto"` and clears the mark on the field's next change;
  `revealField` is also called directly on a nested fixture.
- Composition (AC18): each of the eight blocking `PendingField` classes yields one Bloquant row with its named
  link target; an unmapped class throws from `gapRowOf`.
- Dropped lines (AC19): one row and one checkbox per line; the gate stays closed until every line is confirmed; a
  changed line re-asks and a line that disappears drops its row. Confirmed lines leave the Bloquant group.
- The summary: one À vérifier line per hypothesis kind with its count and a `field-<field>-<subject>` target.
- The happy path, the commit report and the post-horizon residual sale are unchanged in substance: the residual
  row now uses the Z2 wording and the `field-sale-<lot>|<date>` target.

The workbook-to-result path is covered by `etrade.test.ts` and `import/import.test.tsx`, not repeated here.
