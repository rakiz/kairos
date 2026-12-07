# Optimizer.tsx

Module screen for wave O3 (design §9, §15 O3), mounted by `App` on the « Optimisation » tab, after « Runway ». Props: `portfolio`, `fx`, the shared `runwayEdits` (§6.5), the optimizer `edits`/`onEdit`, the session `result`/`onResult`, and the `selection`/`onSelection` pair — all held by `App` so a tab switch keeps them.

Inputs (`OptimizerEdits`): an absent key follows `optimizerDefaultsOf(rules)`; a present key wins. The four CGP choices (CEHR, TMI ceiling, rolling palier, terminal valuation) are on the main panel; `paceSteps`, `maxPasses` and `maxEvaluationsPerSeed` live in the folded advanced block. Each input shows its default, a « modifié » note and a reset that removes the key.

The screen reads the dossier through `toReportedLot` (like the Runway), resolves the year rules through `rulesForYear(RULESETS, year)`, and builds `RunwayParams` from the SAME `runwayEdits` (target, ordering, refresh, horizon, session day) through the `paramsOf`/`medianOf` helpers exported by `Runway.tsx` (with `wait: 0`). The tab says the pace replaces the per-tranche wait (§6.5). `E = session year + horizon − 1` (§1).

Percents from non-integer fractions (growth line, yields, TMI and palier options) use `percentFractionDigits`, so a value such as 0.045 prints « 4,5 % » rather than a false integer.

`optimize(input)` is called ONLY from the run button's click handler, synchronously (§5.4). Before the first result the screen shows « calcul en cours »; no result is computed on mount. A `status: "fatal"` result replaces the whole ranking with one F1 line. Otherwise three columns render the profiles in `secure`, `medium`, `risky` order, with the yield as a percentage, the heuristic notice, the non-advice caption and the price-basis line verbatim.

No candidate is preselected: the prompt line « Choisissez un plan pour afficher son calendrier détaillé. » gates the per-year table of the chosen plan's tranches (`optimizer/PlanCalendar`). There is no chart and no new dependency (§9.5).

Read-only: no `Portfolio` mutator is called (OPT-10; static scan and runtime spies in `Optimizer.test.tsx`).
