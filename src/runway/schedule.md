# schedule.ts

Projected sale calendar of one strategy (runway design §3.2, §3.5, §4.1, §5).

- `targetRoomFor(target, priorRealizedQualifiedGain)`: `max(0, target - prior)` (H38).
- `saleDateIn(anchor, year, params)`: max(anchor, the year's floor — the session day in the session year, else 1 January) (H34). Exported for the optimizer's candidate dates (optimizer design §6.3).
- `buildSchedule(lots, params, rules, ctx, strategy, plan?)`: year by year from the session year to `start + horizon - 1`.
  - With `plan` (optimizer design §6.2), the strategy semantics are bypassed: the anchor is `availableFromDate` for EVERY lot (N-5, OPT-17), every tranche is `reason = "optimized"` (R-11), and per-type lots sell whole on their mapped date (exactly that date) or never (null).
  - Plan mode, qualified branch, one value per year: a numeric pace `p` (room = `max(0, p · target - prior)`, the regular greedy), `"all"` (the whole held pool, room ignored), `"palier"` (exactly `floor(maxYearShare · S_y)` backlog shares — pre-existing lots acquired before `y`, sellable by `y-12-31`, held at the start of `y`, per-type included in the base `S_y`, qualified-only sales, H56/H57; lots floored to 1e-6 / integer, in candidate order), or absent (pace 0).
  - `plan.maxYearShare` must be in (0, 1] when a `"palier"` pace is used; every per-type lot needs an entry (boundary, R5). Absent `plan` = today's behavior, bit-identical.
  - Per-type lots (ESPP, non-qualified RSU) sell whole in their first sellable year, under every strategy (H36a, H36b), without using room.
  - Qualified RSU: anchor = sellable date (regular) or sellable + `waitYears` (B1, B2), per tranche (R14). Sale date = max(anchor, the year's floor) (H34).
  - Under regular and B2 the room is the target less the year's prior realised qualified gain; each sale consumes `shares x basis`. Dossier shares round down to 1e-6; refresh shares round down to an integer (H39). A tranche that fits in the room sells whole, exactly.
  - B1 sells the whole held shares at the anchor, the room ignored (H40).
  - Candidates sort by sale date, then the ordering key (FIFO: sellable date; low-acquisition-first: vest price), then id.
- Reason precedence: `perTypePolicy` > `waiting` (strategy waits, sale in the anchor year) > `refreshWindow` (refresh tranche sold in the last horizon year) > `cap` (partial sale) > `sellable`.
- Pure: the input lots are not mutated (RW-18); the held shares come from the ledger.
- Per-type lots share the candidate order of the qualified lots (sale date, ordering key, id); the engine's D19 routing follows input order on ties.
- A refresh tranche that is partly capped sells an integer (H39); the same tranche as a dossier lot keeps the fraction.
- A lot whose vest price is 0 has no acquisition gain: it is sold whole and uses no room (§5).
- Precedence of the two groups in one year (D1, R10): per-type lots are recorded FIRST, whole, and use no room; the qualified greedy then runs on the target room. A per-type sale never reduces the qualified room, so the qualified cap split is the same with or without per-type lots in the year (RW-13, RW-23, D1 pin).
- `reasonOf` (D7): a refresh tranche sold in the last horizon year is `refreshWindow`, before the `cap` / `sellable` distinction; pinned in `schedule.test.ts`.
