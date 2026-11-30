# schedule.test.ts

Wave-1 schedule cases of the runway design §9: RW-1, RW-2, RW-2b, RW-4, RW-5, RW-13, RW-15, RW-16, RW-17 (the ledger's final state; the per-year held shares are a wave-2 metric), RW-18 (engine copies untouched, the engine accepts the calendar), RW-18b, RW-23, RW-28, the ledger guard and `targetRoomFor`.
- D1 precedence pin (schedule.test.ts:131): a per-type ESPP sale is recorded first and the qualified cap (1500) is unaffected.
- D7 pin (schedule.test.ts:148): a refresh tranche sold in the last horizon year is `refreshWindow`.

- Values pinned by hand from §9 and checked by the engine where a tax value is involved (`simulatePlan` in RW-18, RW-18b through the engine's gain helpers).
- Not covered here: the tax of RW-2 (its FIFO / low-acquisition-first halves are pinned through the projection path at project.test.ts, the D8 case, not in this file).

Added in attempt 4.3:
- The integer floor of a refresh tranche under a binding room (100 shares vs 100.25 for a dossier lot).
- The base-0 rule (vest price 0: sold whole, room untouched for the capped lot).
- The per-type candidate order (FIFO by id, low-acquisition-first by vest price).
- RW-18 engine half: the acquisition-year tax and the budget are equal with and without projected sales; accumulating the sales into `soldShares` makes `simulatePlan` refuse the input (regression pin of the two-object discipline).
