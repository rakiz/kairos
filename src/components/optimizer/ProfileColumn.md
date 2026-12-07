# ProfileColumn.tsx

One of the three columns (secure, medium, risky), with the yield as a percentage from `ctx.yields` printed by `Percent` (D13; a non-integer fraction keeps its fraction digits). Candidates are rendered in the order given by `optimize` (decreasing metric, feasible first) without a rank number or badge.

`identicalLabelsOf(result)` groups the reported bests by their pace map and per-type date map. When two or three profiles report the same vector, each concerned column prints « plan identique pour les trois profils » or « plan identique pour {profils} » instead of presenting the same plan as different (F-1, §9.3).

F2 (mid-search engine error), F3 (no feasible seed), F4 (per-seed budget line) and the P1 comparability flag are printed above the candidates; an errored profile keeps its column and message (DV-2).
