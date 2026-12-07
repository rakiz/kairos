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
- Dropped lines (AC19): N rows of one sheet get N independent checkboxes (one ack never clears its siblings); the gate
  stays closed until every line is confirmed; a changed source label re-asks, renumbering the report order keeps the
  acks, and a line that disappears drops its row. Two admitted holding files with the same `Blocked` sheet, same line
  and a same-named defect get distinct source-keyed labels (`<fichier> — Instantané de détention (Blocked), ligne 2`)
  and acknowledge independently end-to-end (the ack of one leaves the sibling's row and checkbox); two `view: "gl"`
  rejections, mapper-realistic in shape but over a fabricated input, get their own rows (the real-mapper cross-file case is above). The missing-holdings shape (valid post-horizon G&L,
  RS event beyond G&L corroboration, no holding file) keeps the `field-sale-<lot>|<date>` target rendered.
  Confirmed lines leave the Bloquant group; the `line-rejected-<n>` / `line-conflict-<n>` rows are `tabIndex={-1}`.
- W3 marks and ids (AC9, AC16): every defaulted row shows visible « à vérifier — … » beside the value, Z6 disclosures
  are closed on first render, and every real gate/advisory link resolves to a target that opens and focuses.
- The summary: one À vérifier line per hypothesis kind with its count and a `field-<field>-<subject>` target.
- The happy path, the commit report and the post-horizon residual sale are unchanged in substance: the residual
  row now uses the Z2 wording and the `field-sale-<lot>|<date>` target.

The workbook-to-result path is covered by `etrade.test.ts` and `import/import.test.tsx`, not repeated here.
