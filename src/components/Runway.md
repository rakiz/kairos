# Runway.tsx

Module 2 screen (design-runway §7), rendered by `App` on the Runway tab. Props: `portfolio` (the `usePortfolio` return value; only `lots` and `clientContext` are read), `fx` (the FX store), `edits` and `onEdit` (the CGP's inputs, held by `App` so a tab switch keeps them).

The displayed strategy (`strategy: Strategy | null`, `onStrategy`) is also held by `App`, so a tab switch keeps it. `null` means no strategy chosen yet.

Inputs (`RunwayEdits`): an absent key follows the default (recomputed when the rules or the dossier change); a present key is the CGP's value. Defaults: target = `legalThreshold`, horizon and wait = `runwayDefaultsOf(rules)` (H41), refresh grant 0, reference price = median `currentPricePerShare` of the converted RSU lots (H42, 0 when none). Rules: `rulesForYear(RULESETS, year)` per year; the session year's rules feed the defaults.

Order on screen: header (« Module 2 », « Calendrier de cession », deck with the legal threshold), read-only caption (verbatim, §7.4), four inputs and the folded « Hypothèses avancées » (closed), FATAL line (no projection; independent of the selection: the selected strategy's error, or the first error among the three when none is selected) or the projection, in this order: flags, strategy selector, then the calendar of the selected strategy (`runway/CalendarTable`) or, with no selection (`null`), one prompt line « Choisissez une stratégie pour afficher le calendrier détaillé. », then the strip of the three strategies, the chart (`runway/OvershootChart`) and the per-year details (`runway/YearDetail`); the chart and the per-year details are not rendered with no selection.

Only converted lots are simulated (`toReportedLot`, as `Diagnostic.tsx`); a lot that is not converted is counted in the flag « non simulé » with its reason. A throw from the engine is reported as the FATAL line.

Read-only: no `Portfolio` mutator is called (RW-11: static scan of the sources and a runtime spy check, in `Runway.test.tsx`).

FATAL messages go through `explainEngineError` (`util/engineMessages.ts`): French wording, no internal parameter names.

The helpers `medianOf` (the RSU median reference price, H42) and `paramsOf` (the session `RunwayParams` from the edits and defaults, H33/H41/H42) are exported and shared with the Optimiseur tab, which interprets the same session inputs (§6.5).

The strip keeps one row per strategy in `STRATEGIES` order (§9.1 B5): a projected strategy shows its figures, while a strategy that failed on its own shows its strategy label and a single cell spanning the six figure columns with its French error line (`errorLine(explainEngineError(...).text)`). The other strategies keep their figures, and the global FATAL block still replaces the whole projection when the selected strategy errors or all three fail.

RULE-DEVIATION markers (R4): `InputsSection`, `Runway` and `ProjectionSection` are longer than one page; each composes one screen block over a single set of computed values.
