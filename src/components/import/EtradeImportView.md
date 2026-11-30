# EtradeImportView.tsx

Composition of the E*TRADE import view (§7.4 steps 1-6). Holds the pipeline state: the dropped files, the manual role choices, the column overrides (keyed by header signature, reused across files of the same
format), the chosen snapshot and the horizon date (UI state, default today at runtime). Each render derives the roles
(`defaultRoles` overridden by the user), the snapshot identities (`holdingIdentities`) and the mapper input
(`inputFrom`), then runs the pure mapper when a G&L and a benefit view are assigned and the horizon is a valid date.

Takes the App's FX store as the required `fx` prop (the preview converts with `fx.todayIso` as its day, passed on to `LotsTable`).

Part B mount point: the `completionSlot` prop receives `{ result, horizonDate }` and renders inside
`data-slot="completion"`. Nothing is committed here. App.tsx mounts it on the Import tab (App.tsx:81-92), with `ImportCompletion` as the slot.

RULE-DEVIATION R4 (attempt 9.6 correction): the EtradeImportView function is ~77 lines (not the file length); the wiring is kept in one place.

attempt 9.4 addendum: `CompletionState` also carries `reset()` (clears the session after a commit) and `report(summary)` (shows the count-only summary above the view). The summary block is rendered when set.
