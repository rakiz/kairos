# optimizerDefaults.test.ts

Parser cases of the optional `optimizerDefaults` block (optimizer design §8.1, DV-1, schemaVersion 1):

- the bundled block parses to the built-in copy `BUILTIN_OPTIMIZER_DEFAULTS` (values frozen by the wave S report);
- an absent key leaves `optimizerDefaults` undefined and `optimizerDefaultsOf` returns the built-in copy;
- a present key wins key by key, the other keys keep their built-in value;
- an unknown key and a non-object block are refused with the JSON path;
- `paceSteps`: an empty list, a negative or non-finite entry, a list that is not strictly increasing, and a list without `1` are refused (the parser guarantees the §4.1 grid invariants);
- `maxPasses` / `maxEvaluationsPerSeed`: zero, negative or non-integer values are refused;
- `avoidCehrDefault`: non-boolean refused;
- `tmiCeilingDefault`: null accepted; `0` and `1` refused (open (0, 1)); `0.3` accepted;
- `maxYearShareDefault`: null accepted; `1` accepted (closed (0, 1]); `0` and `1.5` refused;
- `terminalValuationDefault`: anything outside `netLiquidation` / `grossResidual` is refused.
