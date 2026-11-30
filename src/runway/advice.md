# advice.ts

Display summary of the compared strategies (runway design §7.2, §7.5).

- `adviceOf(results, lots)`: one line per projected strategy (blocked years, overshoot years, max TMI, total tax over computed rows, residual shares), the FATAL messages, and the dossier shares held at the start.
- No ranking and no recommendation verb (ANTI_PATTERNS #21, RW-12): the strings are the strategy names and the engine messages.
