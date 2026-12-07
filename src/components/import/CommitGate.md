# CommitGate.tsx

Z2 of the Import tab (docs/design-import-ux-redesign.md rev 2.1 §3 B): an in-flow panel, never a fold or a tooltip.
It shows the blocking rows, the inline budget addend and the advisory À vérifier group (rendered by
`HypothesisSummary`). The commit button is disabled exactly when `gate.ready` is false.

Rows arrive from the single gate object built in `ImportCompletion`: pending field gaps, unacknowledged failing
checks and unacknowledged dropped lines. Each row carries its sentence, an optional zone link and an optional
acknowledgement checkbox. A link calls `revealField`: it opens the target's closed disclosures, focuses the
field and marks it until its next change. `checkKey` binds a failing check's acknowledgement to its name and
numbers, so a re-run with other numbers asks again; `ImportCompletion` imports it.

With no blocking row the panel states the empty sentence and how many defaulted values will be saved as hypotheses.
No element of the gate carries a `title` attribute: the reason for the disabled button stays in the flow.
