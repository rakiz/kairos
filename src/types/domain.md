# domain.ts

Domain types for lots, client context and realized gains. Holds no logic.

- `Lot` is a discriminated union on `kind` (`RsuLot` | `EsppLot`).
- `availableFromDate` is the sellable date (Q2, design-etrade-import §5.9). The vest-year income is keyed on `vestDate` (RSU) or `purchaseDate` (ESPP), not on `availableFromDate`.
- D19 inputs per lot: `financialPerformance` (`number | null`, null = acquisition gain of the lot), `performanceBudgetConsumed` (EUR, pre-horizon, absent = 0), `lossRiskAbsent` (exception input, absent = false). Optional so that existing literals (UI) still compile.
- `RealizedGains` is one entry per past sale year (Q3, design-etrade-import §5.9). `ClientContext.realizedGains` is an array; the qualified part counts in its own year only (H15). `capitalGains` is display context only (B3).
- `HypothesisEntry` (design-import-completion-ux §3.1, D2): one default applied to the import — the subject it applies to (a lot id, a grant number, a year, a sale key), the field it fills, the kind (`propose` = the mapper's proposal, `hypothese` = a default rule), the fiscal flag and the French notice. `HypothesisField` is the exhaustive union of the fields that default.
- `LotCommon.hypotheses` and `RealizedGains.hypotheses` are optional: the entries of the defaults that concern that lot (its own fields, its sale keys and its grant's qualification) and that year. Optional so that existing literals (UI) still compile; no engine reader.
- `ClientContext.capitalGainsOptionByYear` is sparse (B4): an absent year uses the rules default (PFU). It applies to the PFU-eligible part only.
- Fields marked inert are carried for later phases (M6, M8, M9, D10); the engine ignores them in Phase 1.
- Rates are fractions (design §0 conventions). Lot amounts are stored in the lot's `currency`; the views that feed the engine are EUR, converted at the rate of each date (D11, `src/fx/convert.ts`). `vestPricePerShare` / `purchasePricePerShare` are in the lot currency too.
- `ClientContext.otherInvestableAssets` (EUR) feeds the concentration view; `expectedStockGrowthPct` feeds the unvested projection. Neither affects the Phase 1 tax engine.
