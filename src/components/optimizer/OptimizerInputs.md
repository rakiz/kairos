# OptimizerInputs.tsx

The optimizer's input block (§8.3, §6.5).

Main panel: « Éviter la surtaxe CEHR » (oui/non), « Plafond de TMI » (aucun plus the bracket rates read from `rules.incomeTax.scalePerPart`), « Palier » (aucun plus values derived from the rules default), and « Valorisation des actions restantes » (liquidation nette / valeur brute, pro-détention). TMI and palier labels use `percentFractionDigits`, so a non-integer fraction is never shown as a false integer. Every input shows its default, a modified note and a reset. The folded advanced block carries `paceSteps`, `maxPasses` and `maxEvaluationsPerSeed` with the same badge/reset pattern.

The palier options are derived from the default fraction and the current edit, never from a literal in the JSX (ANTI_PATTERNS #18). One note lists the planning inputs shared with the Runway; another states that the pace replaces the per-tranche wait, so `waitYears` is not used here (§6.5).
