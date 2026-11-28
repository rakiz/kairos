# domain.ts

Domain types for lots, client context and realized gains. Holds no logic.

- `Lot` is a discriminated union on `kind` (`RsuLot` | `EsppLot`).
- Fields marked inert are carried for later phases (M6, M8, M9, D10); the engine ignores them in Phase 1.
- Amounts are EUR and rates are fractions (design §0 conventions).
- `ClientContext.regimeByYear` is sparse: an absent year uses the rules default.
- `ClientContext.otherInvestableAssets` (EUR) feeds the concentration view; `expectedStockGrowthPct` feeds the unvested projection. Neither affects the Phase 1 tax engine.
