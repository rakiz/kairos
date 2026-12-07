# importInput.ts

French copy and the file-to-input pipeline of the E*TRADE import view (§7.4 steps 1 to 6). Pure.

- `PRIVACY_NOTICE`: the import notice, verbatim (French). It announces the FX GET surface: the files stay in the browser, and the displayed-price FX conversion sends only the currency pair and the dates (no amount, no identity) to frankfurter.dev.
- `VIEW_LABEL`, `STATUS_LABEL`, `XLSX_ERROR_LABEL`: the French copy of view slots, field statuses and reader error kinds.
- `DERIVED_STATUSES`: the statuses whose source is revealed on focus (§7.4 step 4).
- `IngestedFile`: one dropped file, read or failed (id assigned by the view).
- `PRIVACY_NOTICE` is shown once by `EtradeImportView`, not by the drop targets.
- `Field` (`gl`, `benefit`, `snapshot`), `FIELD_LABEL`, `FIELD_HINT`: the three import fields of the view.
- `fieldAccepts(field, file)`: THE per-field gate. Admits a file when one of its recognised views belongs to the field;
  otherwise a typed `FieldReject` (unreadable, unrecognised, wrong-view with the views detected, set-aside with its
  dropped reason). A rejected file never reaches the mapper input and is never routed to another field.
- `admitFiles(entries, field, files)`: applies the gate in arrival order. G&L and benefit hold one file (latest admitted
  wins); the snapshot field caps at 2 holding files and 1 benefit-type cross-check (`snapshot-full` otherwise).
- `entryStatus(entry, roles)`: the status line of a file as words (admitted view, or the rejection reason).
- `rolesOf(entries)`: roles of the admitted files. The snapshot pair goes principal then alternatif by name (order-independent).
- `admittedFiles(entries)`: the admitted files only; the mapper input is built from these.
- `inputFrom(files, roles, overrides, snapshot, horizonDate)`: the `EtradeInput` of the current roles. Files with no
  role are not read; a set-aside file is echoed as `dropped` with the reason recognition gave it. The view passes admitted files only, so `dropped` is empty there. The picked slots are also stamped with their admitted file's name
  (`glFileName` … `holdingBenefitTypeFileName`, additive; nothing stamped when a slot is not picked), so the mapper's
  rejected[] entries carry the file the parse read.
- `withProposals(files, roles, userOverrides, snapshot, horizon, proposals?)` (W4, §3 D, DEV-1): builds `inputFrom`
  with an empty override record, derives `proposedDuplicateColumns` (unless the caller supplies the already memoised
  header pass), then builds the mapper input with `{ ...proposals, ...userOverrides }` — the user's pick wins. Returns
  `{ input, proposals }`. The view memoises the header pass on the admitted files and the horizon date, NOT on
  overrides: an override change re-runs only the mapper, a file change re-runs the header pass. No proposal is stored.
- `overrideKey(signature, header)`: the mapper's `columnOverrides` key (etrade.md, M3).
- `todayIso(now)`: local calendar date, used as the default horizon (UI state; the mapper still receives it).
- `RESIDUAL_LABEL`: the French labels of the §5.7 residual taxonomy (`derived-residual`, `unreconciled`, `manual-price`); `manual-price` reads « prix de vente après horizon : hypothèse au prix comptable actuel, modifiable ».
- `rejectedLabel(entry)`: the rejected[] convention (etrade.md), source-keyed for the gate: the admitted file
  (`entry.fileName`, when the mapper stamped one), then the mapped sheet (`entry.sheet`, with a view fallback when
  empty) plus `, ligne <n>` when the mapper carried a source-file line. `view: "lot"` reads « Lot … » (the lot key
  already) and `view: "holding"` reads « <fichier> — Instantané de détention (…) ». Two rejections of one sheet
  stay distinct — including the same sheet name from two admitted files (e.g. `Blocked` in both holding files, or
  `Restricted Stock` on both the benefit and the holding-by-benefit-type sides) — so one Z2 acknowledgement never
  clears another row (W3 review 5.2; the two-file limitation is lifted by the additive `fileName` stamp).
