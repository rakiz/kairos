# refresh.ts

Synthetic refresh lots of the runway (runway design §3.3, R9, R13, R17).

- Cadence (from `RefreshCadence`, read from the rules JSON): one grant on `${year}-${grantMonthDay}`; cliff at `cliffMonths` with `cliffFraction` of the grant; then `quarterlyTranches` tranches every `quarterlyMonths`, each `(1 - cliffFraction) / quarterlyTranches`.
- Vest price of a tranche: `referencePricePerShare x (1 + g)^(vestYear - sessionYear)`; the reference is the session-date price (H42). Shares per tranche: `floor(value / vest price)` (H39); a tiny epsilon guards exact ratios.
- Sellable date: vest + `sellableDays` (H44). Each tranche's `currentPricePerShare` is the reference, so the price path of the schedule applies to it.
- `refreshTranches(grantYear, cadence, params, ctx)`: the 13 tranches of one grant, zero-share tranches included. The annual value and the reference are read from `params.refresh` (the single copy of the input; the signature deviates from design §3.2, which listed a separate `input`).
- `refreshLots(cadence, params, ctx)`: window of grant years `start+1 .. start+horizon-6` (R9). Returns the lots with shares > 0 (the engine rejects zero-share lots), the modelled grants, the first unmodelled grant year (`null` when the annual value is 0), and the modelled grants that round to zero shares (RW-7).
