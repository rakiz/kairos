# hypotheses.test.ts

Unit tests of `hypotheses.ts` with fabricated values: every default carries its field, its kind, its fiscal flag
and the exact notice of §5.3; the counting rule counts distinct `(field, subject)` pairs; the first acquisition date
of a grant is the earliest one.
The notices are quoted in the test, so a change of the French copy fails here.
- The sellable default is per lot kind: `availableFromDateHypothesis(subject, "RSU" | "ESPP")` carries `NOTICE.sellableRsu`
  or `NOTICE.sellableEspp`.
- `addDaysIso` is UTC calendar arithmetic; the leap oracle `addDaysIso("2024-02-29", 365)` = `"2025-02-28"` is pinned.
