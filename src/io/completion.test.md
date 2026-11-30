# completion.test.ts

Pure tests of `completion.ts`: an unfilled year is skipped (never a zero), a complete year lands with its derived qualifiedGain and its capital gains (and passes validateSimulationInput), the optional fields apply to a committed RSU
lot (holder trimmed, empty holder keeps the default), the import's realized-gain entries replace their own years only.
A complete year with no capital gains of its own lands at 0, with the hypothesis entry that says so (design-import-completion-ux §4 c1, D3): the assembler applies the default, `completion.ts` is unchanged.
The A5 block (design-import-completion-ux §8) runs on the clean dossier fixture: every committed lot carries its assembled
hypotheses; a grant entry is on every lot of its grant (both kinds present); year entries sit on their realized year; the summary
counts one line per field, the total, the fiscal ones and the dropped lines from the assembled list (no hard-coded counts), and
the skipped ids; `availableFromByLotKind` pinned on the clean dossier (value and derivation: `completion.test.ts:165`). The existing summary expectations carry the new fields (zero on an unfilled import).
