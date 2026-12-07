# Optimizer.test.tsx

Screen-level tests for wave O3 (§15 O3). `src/optimizer/optimize` is mocked with a spy returning a small canned `OptimizeResult`, so these tests cover the screen, not the engine or the search (the oracles are O2's). The harness holds the result and the selection in parent state, as `App` does.

- No result and no preselection: the prompt line gates the detailed calendar; clicking « Afficher le calendrier » reveals it.
- The heuristic notice (§9.2), the non-advice caption (§9.3), the price-basis line and the three profile columns with their yields are present.
- RW-12-style scan: no forbidden verb, no rank badge (`data-rank`), no « à l'horizon » copy; the identical-plan line appears once per column.
- The canned result now carries the run's `spanEnd`, `palierBindingYears`, `freshSharesSoldByYear`, `tmiMax` and refresh report, matching the fields the screen reads.
- The CSG row line, the valuation line with its CEHR clause, and the `hors horizon : ligne ... non comptée` variant from a canned result whose carried span end exceeds E+2. The CSG line reads the carried span end, not the last row.
- The valuation line is absent when no sellable residual remains; « valeur brute, pro-détention » appears only under the gross variant; the F5 refresh-flag strings are asserted verbatim.
- F2 (per-profile error), F3 (no feasible seed), F4 (budget line), F5 (P1 comparability and unsellable shares) and the F3-bis infeasibility label render from the mock.
- F1 is global: a fatal result shows one error line and no column.
- Run behaviour: the busy line is present before the click, `optimize` is not called on mount, one click calls it once and shows the results.
- The CGP edits commit with the absent-key convention; an advanced edit resets to `undefined`.
- OPT-10: a static scan of the optimizer UI sources and runtime mutator spies prove no `Portfolio` mutator is reachable.
