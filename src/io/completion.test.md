# completion.test.ts

Pure tests of `completion.ts`: an unfilled year is skipped (never a zero), a complete year lands with its derived qualifiedGain and its capital gains (and passes validateSimulationInput), the optional fields apply to a committed RSU
lot (holder trimmed, empty holder keeps the default), the import's realized-gain entries replace their own years only.
A complete year with no capital gains of its own lands at 0, with the hypothesis entry that says so (design-import-completion-ux §4 c1, D3): the assembler applies the default, `completion.ts` is unchanged.
