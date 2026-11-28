# defaults.ts

`RULES` is the single ruleset the UI loads (`config/rulesets` `RULESETS[0]`, the composition root).
`defaultClientContext()` builds an empty dossier: single, one part, zero income, yields copied from
`RULES.yieldDefaults` (D13, D15b). Lives apart from the hook so that `demo.ts` and `usePortfolio.ts`
do not import each other (a cycle would read `RULES` before it is initialised).
`realizedGains` is an empty table (one entry per past sale year, Q3); `capitalGainsOptionByYear` is empty
(sparse, B4: absent year = PFU default, D19).
