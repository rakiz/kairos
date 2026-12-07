# types.ts

The optimizer's data shapes (optimizer design §6.2).

- `CandidateOrigin`: `search-S0` | `search-S1` | a Runway `Strategy` (the Runway candidates are scored as candidates, §6.1).
- `Candidate`: `paceByYear` (readonly map, one `number | "all" | "palier"` per horizon year — the number is a euro-room multiplier `p·target`, `"all"` is the held pool, `"palier"` is the backlog step of §4.1), `perTypeSaleDate` (one ISO date or `null` per per-type lot), `tranches` (the projected calendar), `origin`.
- `TerminalValuation`: `netLiquidation` (default, Q-H i — the residual sells on 1 January E+1 and is taxed by the engine) | `grossResidual` (Q-H ii, pro-holding — valued at price(E) × shares, undiscounted and untaxed).
- `CandidateEvaluationInput`: the composed lot list (dossier copies, original `soldShares`, plus the refresh lots, §3.2 — built once per run by the caller), the session params, `ClientContext`, the `RulesResolver`, the `Candidate`, the profile yield `r` as a fraction, and `terminalValuation`.
- `CandidateEvaluation`: the engine RS rows (`rows`, ∩ [start, E+2], §3.1 invariant (i)), the metric `w`, the report figures (`cashToE` = C_r of D-7, `conversion`, `residualShares`, `residualValueAtE`, `deconcentration`, `unsellableShares`) and the `scoringSales` (the terminal-liquidation scoring events, `[]` under `grossResidual`).
- The search stop reasons (`converged` | `passes` | `budget`) belong to wave O2 and are deliberately not declared here.
