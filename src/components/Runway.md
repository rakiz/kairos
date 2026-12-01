# Runway.tsx

Module 2 screen (design-runway §7), rendered by `App` on the Runway tab. Props: `portfolio` (the `usePortfolio` return value; only `lots` and `clientContext` are read), `fx` (the FX store), `edits` and `onEdit` (the CGP's inputs, held by `App` so a tab switch keeps them).

The displayed strategy (`strategy`, `onStrategy`) is also held by `App`, so a tab switch keeps it.

Inputs (`RunwayEdits`): an absent key follows the default (recomputed when the rules or the dossier change); a present key is the CGP's value. Defaults: target = `legalThreshold`, horizon and wait = `runwayDefaultsOf(rules)` (H41), refresh grant 0, reference price = median `currentPricePerShare` of the converted RSU lots (H42, 0 when none). Rules: `rulesForYear(RULESETS, year)` per year; the session year's rules feed the defaults.

Order on screen: header (« Module 2 », « Calendrier de cession », deck with the legal threshold), read-only caption (verbatim, §7.4), four inputs and the folded « Hypothèses avancées » (closed), FATAL line (no projection) or the projection: flags, strategy selector, calendar of the selected strategy (`runway/CalendarTable`), strip of the three strategies, chart (`runway/OvershootChart`), per-year details (`runway/YearDetail`).

Only converted lots are simulated (`toReportedLot`, as `Diagnostic.tsx`); a lot that is not converted is counted in the flag « non simulé » with its reason. A throw from the engine is reported as the FATAL line.

Read-only: no `Portfolio` mutator is called (RW-11: static scan of the sources and a runtime spy check, in `Runway.test.tsx`).

FATAL messages go through `explainEngineError` (`util/engineMessages.ts`): French wording, no internal parameter names.

RULE-DEVIATION markers (R4): `InputsSection`, `Runway` and `ProjectionSection` are longer than one page; each composes one screen block over a single set of computed values.
