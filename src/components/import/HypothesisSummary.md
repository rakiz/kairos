# HypothesisSummary.tsx

The summary zone of the completion, always visible (design-import-completion-ux §6.1, U7). One line per hypothesis kind
with its count, fiscal lines named ("hypothèse fiscale"), one sellable line per lot kind (RSU: vest + 365 jours; ESPP: date d'achat, the windows-unknown caveat), then the blocking,
failing-check and dropped-line counts. Each line links to its zone by anchor; the zones are closed `<details>` and the
browser opens a closed disclosure on fragment navigation.

`failingCount` is the UNACKNOWLEDGED failing checks (the gate's number, CommitGate). The dropped-line count is `droppedLinesOf` (ChecksReport), the same count the rejects zone badge shows. Every count comes from ONE `ImportSummary` (W6, §6.4): `hypothesisByField[field][kind]` for the per-kind lines, `availableFromByLotKind` for the two sellable lines (RSU and ESPP, each omitted at 0), the
blocking and failing counts from the same gate state the commit uses. `summaryLines` is the pure line builder; a line
whose count is 0 is omitted.
