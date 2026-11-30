# ChecksReport.tsx

Reconciliation report of the E*TRADE import (§7.4 step 5): the mapper's checks (expected, actual, conforme or écart
as words), the residuals with their §5.7 labels, and the rejected rows and conflicts (`rejectedLabel` convention of
etrade.md). Snapshot grant differences are shown by `SnapshotSelector`, not here.

wave 3 (design-import-completion-ux §6.2, §7.3): the sections are split by `part`. `"read"` (the reconciliation checks and
the residuals) sits in the closed « Données lues dans les fichiers » zone (`ReadFieldsZone`); `"rejects"` (the rejected
rows and conflicts) is the closed « Lignes rejetées et conflits (r / c) » zone of the completion, with its count badge and
the line that says the information is in the files but malformed or contradicted (the tool does not guess). `keptConflicts` / `droppedLinesOf` are the shared filters: the summary and the zone badge count the same conflicts. `part` is required:
the no-`part` branch was production-dead and is removed.
