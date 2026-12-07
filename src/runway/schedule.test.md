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

Added in wave O1 (optimizer design §6.2):
- Plan mode (`buildSchedule(..., plan)`): OPT-2 at schedule level (pace 1 in 2026 and 2027 → 1 500 sh 2026-11-30, 500 sh 2027-01-01, reason `optimized`); OPT-17 (the plan-mode anchor is `availableFromDate`, never the B1/B2 anchor, even with `waitYears` set); absent pace = 0; `"all"` sells the whole held pool; `"palier"` sells exactly `floor(m · S_y)` backlog shares (500 in 2026, 375 in 2027; fresh vest-year lots excluded per F-3); a per-type lot sells whole on its mapped date (exactly that date) or never (null); boundary refusals (R5): a missing per-type entry, a `"palier"` pace without `maxYearShare` in (0, 1], a negative pace, `maxYearShare` > 1.
