# ImportCompletion.tsx

Container of the completion and commit (§7.4 items 7-8). Holds the manual inputs, the optional lot fields, the check
acknowledgements and the saved context. Each render assembles the import (`assembleEtradeImport`, the RULES of the
app) and derives the gate (`canCommit` and the acknowledgements). On commit: `commitPayload` builds the lots, sales and
realized gains; the context is the saved one (or the current dossier), its realized gains merged by year
(`mergeRealizedGains`) and its payroll-ESPP flag set when derived; `commitImport` lands it in the store; `report` shows the
counts; `reset` clears the import session. No client value is logged or displayed in the summary.

attempt 9.5: the summary reports the skipped lot ids (`skippedLotIds`) returned by the store; the sales of skipped lots are not landed.

attempt 9.6: acknowledgements are keyed on name + expected + actual (a re-run with new numbers re-asks); a re-run with a new grant closes the gate.

attempt 8.2: the commit report's `droppedLines` is `result.rejected.length + result.conflicts.length` (the payload has no result; the caller passes it to `summaryOf`).

wave 3 (design-import-completion-ux §6, §7.3): the top of the completion is the summary zone (`HypothesisSummary`, from ONE
`summaryOf` over the whole assembled import) and the remaining blocking entries (`RemainingGaps`); then the closed zones
(`CompletionForm`) and the commit gate (`CommitGate`, which reads the same `blockingCount`).
