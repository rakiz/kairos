# EtradeImportView.tsx

Composition of the E*TRADE import view (§7.4 steps 1-6). Holds the pipeline state: the admitted and rejected files
(one list of `FieldEntry`, each tagged with its field: G&L étendu, Historique des avantages, Instantané de détention),
the column overrides (keyed by header signature, reused across files of the same format), the chosen snapshot and the
horizon date (UI state, default today at runtime). Each drop goes through `admitFiles` (the per-field gate). Each render
derives the roles (`rolesOf`), the snapshot identities (`holdingIdentities`) and the mapper input (`withProposals` over the
admitted files only), then runs the pure mapper when a G&L and a benefit file are admitted and the horizon is a valid date.
W4 (§3 D, DEV-1): `useMemo` on `admitted` + `horizonDate` (never on `overrides`) runs the header pass once; identity and
mapper inputs reuse those proposals, so a manual column pick re-runs only the mapper. The proposals reach `ImportReport`.

Layout: kicker, one framing sentence with the « cas type » action (`CasTypeButton`, shown when the `demo` prop is given),
the demo status and the privacy notice (once), then three `ImportField` blocks (G&L required, benefit required, snapshot
optional), the horizon date, the gate message and, when ready, the read zones and the completion slot. The commit report
is owned by `App.tsx` and rendered in Z0 (`DossierContinuity.tsx`), not in this view.

W3 (rev 2.1 §3 A): `FileDrops` is the Z1 collapse. Once the G&L and benefit files are admitted, only the three drops fold
into « Fichiers : {n} reconnus. » + the « Modifier les fichiers » toggle; the toggle re-opens them (and closes them
again). The drops stay mounted but `hidden` while collapsed, so a file read still in flight can reach the pipeline.
The kicker, intro, demo status, privacy notice, horizon and snapshot selector stay in place.

Takes the App's FX store as the required `fx` prop (the preview converts with `fx.todayIso` as its day, passed on to `LotsTable`).
The optional `demo` prop (`{ lotCount, loadDemo }`) carries the App's portfolio demo loader: this view does not own the
portfolio. App.tsx passes it on the Import tab (App.tsx:101), so the « cas type » action is rendered in the app.

Part B mount point: the `completionSlot` prop receives `{ result, horizonDate, reset }` and renders inside
`data-slot="completion"`. Nothing is committed here. App.tsx mounts it on the Import tab, with `ImportCompletion` as the
slot; App wires the commit's `report` callback directly to its own state, so the report survives a tab switch.

RULE-DEVIATION R4 (attempt 5.1): the EtradeImportView function is ~87 lines (not the file length); the wiring is kept in one place.

`CompletionState` carries `reset()` to clear the session after a commit. The demo status and `PRIVACY_NOTICE` stay in
the view; the post-commit report moved out with W2.

wave 3: the horizon date carries its explanation under the input (§6.5, verbatim); the read view (`LotsTable` and the
reconciliation sections) is a closed zone (`ReadFieldsZone`); the commit status line reports the dropped lines.
