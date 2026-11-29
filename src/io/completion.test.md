# completion.test.ts

Pure tests of `completion.ts`: an unfilled year is skipped (never a zero), a complete year lands with its derived qualifiedGain and its manual capitalGains (and passes validateSimulationInput), the optional fields apply to a committed RSU
lot (holder trimmed, empty holder keeps the default), the import's realized-gain entries replace their own years only.
