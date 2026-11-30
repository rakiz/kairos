# importInput.ts

French copy and the file-to-input pipeline of the E*TRADE import view (§7.4 steps 1 to 6). Pure.

- `PRIVACY_NOTICE`: the drop-zone notice, verbatim (French). It announces the FX GET surface: the files stay in the browser, and the displayed-price FX conversion sends only the currency pair and the dates (no amount, no identity) to frankfurter.dev.
- `VIEW_LABEL`, `STATUS_LABEL`, `XLSX_ERROR_LABEL`: the French copy of view slots, field statuses and reader error kinds.
- `DERIVED_STATUSES`: the statuses whose source is revealed on focus (§7.4 step 4).
- `IngestedFile`: one dropped file, read or failed (id assigned by the view).
- attempt 9.6: `defaultRoles` visits the files by name (order-independent); `inputFrom` echoes every set-aside file with its recognised reason.
- `defaultRoles(files)`: a file with a single candidate takes it, a slot taken once; a holding file (two candidates)
  takes holdingStatus for the first and byStatus for the second; otherwise unassigned (null) for the user.
- `inputFrom(files, roles, overrides, snapshot, horizonDate)`: the `EtradeInput` of the current roles. Files with no
  role are not read; a set-aside file is echoed as `dropped` with the reason recognition gave it (`cross-check-only` for the collapsed G&L, `subset-of-expanded` for the others).
- `overrideKey(signature, header)`: the mapper's `columnOverrides` key (etrade.md, M3).
- `todayIso(now)`: local calendar date, used as the default horizon (UI state; the mapper still receives it).
- `RESIDUAL_LABEL`: the French labels of the §5.7 residual taxonomy (`derived-residual`, `unreconciled`, `manual-price`).
- `rejectedLabel(entry)`: the rejected[] convention (etrade.md): a lot rejection by lot key, a snapshot rejection, a row rejection by sheet and row.
