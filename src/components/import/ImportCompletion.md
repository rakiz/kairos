# ImportCompletion.tsx

Container of the completion and commit (§7.4 items 7-8). Holds the manual inputs, the optional lot fields, the check
acknowledgements and the saved context. Each render assembles the import (`assembleEtradeImport`, the RULES of the
app) and builds ONE gate object (`gateOf`): `bloquant` holds a row per blocking pending field, per unacknowledged
failing check and per unacknowledged dropped line; `aVerifier` holds the advisory defaults; `ready` is
`bloquant.length === 0`. On commit: `commitPayload` builds the lots, sales and
realized gains; the context is the saved one (or the current dossier), its realized gains merged by year
(`mergeRealizedGains`) and its payroll-ESPP flag set when derived; `commitImport` lands it in the store; `report` shows the
counts; `reset` clears the import session. No client value is logged or displayed in the summary.

attempt 9.5: the summary reports the skipped lot ids (`skippedLotIds`) returned by the store; the sales of skipped lots are not landed.

attempt 9.6: acknowledgements are keyed on name + expected + actual (a re-run with new numbers re-asks); a re-run with a new grant closes the gate.

attempt 8.2: the commit report's `droppedLines` is `result.rejected.length + result.conflicts.length` (the payload has no result; the caller passes it to `summaryOf`).

rev 2.1 wave 1 (docs/design-import-ux-redesign.md): the gate (`CommitGate`, which holds both the Bloquant rows and
the `HypothesisSummary` À vérifier group) sits above the closed zones (`CompletionForm`). The budget addend stays
inline inside the gate; every other blocking row carries its own link or acknowledgement.
