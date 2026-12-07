# HypothesisSummary.tsx

The À vérifier group of Z2 (rev 2.1 §3 B): the advisory inventory of the import's defaults, never a readiness input.
`summaryLines` builds one line per hypothesis kind from the one `ImportSummary` and the assembled hypotheses, with
the rev-5 §6.1 wording prefixed « À vérifier : »; the sellable line is split per lot kind. Each line links to the
first input of its field and leaves the commit button untouched.

The caveat under the list states that answers entered here are not kept on re-import and that an existing lot is
not replaced. `Aucune valeur à vérifier.` is the group's empty state.
