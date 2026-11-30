# Runway — sale-advice module (Module 2), rev 3.1

Status: design contract, rev 3.1 (attempt 1.4: round-2 review, bounded rev closed — N1–N6 blocking prescriptions, N7–N13 nits; see §15). No code written. Date: 2026-11-30.
Scope (files this design touches, all NEW unless noted): `src/runway/` (pure: `types.ts`, `schedule.ts`, `refresh.ts`, `ledger.ts`, `project.ts`, `d19.ts`, `compare.ts`, `advice.ts`, each with `.md` + `.test.ts`), `src/components/Runway.tsx` (+ `.md`, `.test.tsx`), `src/components/runway/*` (presentational pieces, incl. the Recharts wrapper `OvershootChart.tsx`, the D19 display `D19Channel.tsx`), `src/App.tsx` (Runway tab wiring + hoisted parameter state, ~10 lines), `src/config/tax-rules-2026.json` + `src/types/rules.ts` + `src/config/parseTaxRules.ts` (one OPTIONAL `runwayDefaults` block, §8.3), `package.json` + lockfile (wave 3 only: `recharts` pinned; `react-is` only if the suite fails, §8.5). The ENGINE is NOT edited (zero diff under `src/engine/`).
Contract: SPEC.md Module 2 (:28-30, :289-291), D3 (:97-102), D8 (:117-120), D9 (:121-123), D10, D15 (:161-171), D16, D19 (:176-186), stack (:56, :240); TODO.md:15, :63; INPROGRESS.md:11-14; DESIGN_SYSTEM.md §2.5 (:66-72).
Data rule: this document cites no client row, lot value or identifier. Oracles in §9 are hand-computed fixtures (`src/engine/fixtures.ts` set, placeholder scale), not dossier values.
Verification status of this revision:
- Code and doc citations re-read in attempt 1.4 (§2.2).
- Probe values quoted from the review (labelled "probe") were produced by the reviewer's run of the engine; they are REUSED as oracles and NOT re-executed here. Wave 2 re-runs them (the harness, §9.0) before they become expectations.
- Hand values from attempt 1 (RW-8, RW-9, RW-10) are kept.

## 0. Decisions at a glance

| # | Question | Decision (one line) |
|---|---|---|
| R1 | Nature | Read-only ADVICE: a sale calendar projected from the dossier and the CGP's inputs; writes nothing into the dossier, blocks nothing (§1, §7.4). |
| R2 | Tax math | ZERO new tax math. Tax comes from `simulatePlan` (`src/engine/simulate.ts:78`) and from the EXPORTED cession helpers (§3.7, N2), which the runway calls, never re-implements. |
| R3 | Two lot objects (N1) | ENGINE copy: the dossier lot with its ORIGINAL `soldShares`, never mutated; it is the only lot passed to `simulatePlan`. LEDGER: a display-only record of projected sold shares (`ledger.ts`). |
| R4 | Saleable universe | Held = `shares − soldShares` of the ENGINE copy (D16). The dossier's `portfolio.sales` are never replayed (already taxed). The runway's schedule decrements the LEDGER, not the engine copy (§3.4). |
| R5 | Cap room | `room_y = max(0, target − priorRealizedQualifiedGain(y))`; target ≤ legal alone does NOT give overshoot 0 (§4.1). |
| R6 | Ordering (N6, N7) | The engine allocates in SALE-DATE order (`year.ts:27-28`, `cession.ts:77`). The D8 knob orders lots that SHARE a sale date; across distinct dates the sale date wins. The schedule sorts by (saleDate, ordering key, id) (§5). |
| R7 | D19 display (N2) | Per YEAR (not per tranche). `budgetUsed` and `exceptionTranches` come from a re-derivation that calls the exported helpers on the same synthesized input and is pinned to agree with the engine's `cessionSalaryGain`/`cessionPfuGain` (§3.7). |
| R8 | Row set (N3) | Rows = horizon ∩ engine span. The N+1 CSG-deduction year appears only if inside the horizon. `totalTaxHorizon` sums the COMPUTED rows of that set (§3.4). |
| R9 | Refresh sale window (N4) | Refresh grants for vest years start+1 … start+horizon−2; each is eligible from 1 January of the year after its vest and must be sold by the horizon's last year; an unsold refresh share at the horizon end is residual (§3.3). |
| R10 | Precedence (N5) | PER-TYPE POLICY WINS: ESPP (H36a) and non-qualified RSU (H36b) are sold whole in their first sellable year EVEN under B1 and B2. The wait applies to QUALIFIED RSU only (§3.5, RW-23). |
| R11 | Engine span beyond (B5 from rev 3) | Years inside the span: computed (tax from the engine). Years after the span inside the horizon: stock only, tax « — » (§3.4). |
| R12 | Context gate (N10) | Every `validationError` string is FATAL (no projection, error line): the engine would throw on it. Flagged, not fatal: `annualGrossIncome = 0`, non-simulated lots (with reason), default hypotheses (§7.2). |
| R13 | Refresh basis and reference (B3 from rev 3) | Basis = VEST price; cap consumed at SALE; typed amount = VEST value; each refresh sale also creates a D19 gain (sale − vest); reference price = one CGP input H42 (median default). |
| R14 | Chart (R12) | Recharts 3.11.3 pinned; DS §2.5 value labels; legal line oxblood labelled from `rules.legalThreshold` (N11); target line ink dashed. |
| R15 | Scope (W7) | ONE calendar per session; the A/B1/B2 strip is its metrics, not the Module 4 scenario comparison. D10 ESPP recurring plan: OUT (§6). |
| R16 | Editorial defaults (Q2, Q3) | ACCEPTED: horizon 10, wait 3, vest dates 15 June / 15 March + 15 September, per-type policy H36a/H36b (§8.3). |

## 1. Goal

Given a loaded dossier, a valid ClientContext and the CGP's refresh inputs, the Runway tab shows, in one screen, for each lot which fraction is sold in which year under the chosen ordering and target cap, and for each strategy (regular; wait then liquidate; wait then capped) the year-by-year engine result — cap channel (acquisition gain, cap consumed, overshoot) and D19 channel (salary part, PFU part, budget used, exception) — with every assumption visible.

Verifiable form:
(a) on the RW fixtures of §9, the schedule and the engine totals match the oracles to 0.005 EUR (or the exact shares);
(b) on any input, the regular strategy A has `overCapGross = 0` in every computed year PROVIDED the room of §4.1 is used;
(c) the Runway tab never calls a mutator of `usePortfolio` (RW-11), and the ENGINE copy's `soldShares` equals the dossier's at every point (RW-18);
(d) the rendered summary contains no recommendation verb (RW-12);
(e) no tax figure is shown for a row the engine did not compute (R11).

## 2. Current state (grounded)

### 2.1 Facts

- The Runway tab is a placeholder: `src/App.tsx:14` declares `TABS`; `App.tsx:95-104` renders « Module à venir » for every tab that is not Diagnostic or Import.
- The dossier store exposes lots, sales, importedIds, clientContext (`src/hooks/usePortfolio.ts:10-30`). The runway needs only reads.
- Lots carry the D19 fields and provenance: `financialPerformance`, `performanceBudgetConsumed`, `lossRiskAbsent`, `hypotheses?: HypothesisEntry[]` (`src/types/domain.ts:61`, `LotCommon`).
- Engine entry points to REUSE:
  - `simulatePlan(input, resolveRules): YearPlanResult[]` (`src/engine/simulate.ts:78`). Its span: `horizonOf` (`simulate.ts:34-42`) returns `start = horizonStartYear`, `end = max(acquisition years of all lots, sale years, start) + 1`. Lot acquisition years count as events.
  - `routeCessions(input, resolve): Map<number, YearCession>` (`src/engine/cession.ts:76`, EXPORTED; called at `simulate.ts:82`): sorts the sales by saleDate, routes each through D19 with the budget consumed in order, returns per-year sums (`salaryGain`, `pfuGain`, `lossAmount`, `legacyGains`) BEFORE loss netting. It does not return `budgetUsed` or the exception flag.
  - Exported helpers used by the re-derivation (N2): `holdingExceeds(availableFromDate, saleDate, years)` (`cession.ts:21`), `performanceBudgetLeft(lot, consumedInHorizon, rules)` (`cession.ts:32`), `cessionRegimeOf(lot, sale, gain, budgetLeft, rules)` (`cession.ts:39`, returns `salaryGain, pfuGain, legacyGain, lossAmount, budgetUsed`).
  - `capRemainingFor(year, ctx, rules)` (`src/engine/gains.ts:6`): room = LEGAL threshold − realized qualified gains of that year (H15).
  - `qualifiedBase(lot, shares, salePrice, rules)` (`gains.ts:21`); `rsuBasisPerShare` (`gains.ts:15-17`): `capped ? min(vest, sale) : vest`; `capitalGainOnSale` (`gains.ts:48-56`); `nonQualifiedVestGain` (`gains.ts:37-38`).
  - `rulesForYear(rulesets, year)` (`src/config/resolveRules.ts:80`).
  - `validationError(lots, context, rules)` (`src/engine/portfolio.ts:66`): runs `validateSimulationInput` with `sales: []`, so it checks lots, context and the horizon only; sale checks happen inside `simulatePlan`.
  - `computeYear` (`src/engine/year.ts:94`) is NOT called directly.
- Engine sale and budget reads of `soldShares` (N1):
  - `validate.ts:57`: `soldShares` between 0 and `shares`.
  - `validate.ts:118-122`: cumulative sales of a lot must not exceed `shares − soldShares`.
  - `cession.ts:30-35` (`performanceBudgetLeft`): `remainingShare = (shares − soldShares) / shares`, budget = multiple × performance × remainingShare − consumed before − consumed in horizon.
  - `year.ts:59` (`vestIncome`): non-qualified vest gain on `shares − soldShares`.
  - Consequence: the engine copy's `soldShares` must stay at the dossier's original value. Accumulating the projected sales into it makes `simulatePlan` throw (the cap counts them twice) and changes the budget and the vest gain (probe, review).
- Engine ordering: `allocateSales` sorts a year's sales by saleDate (`year.ts:27-28`, stable sort, ties keep input order); `routeCessions` sorts by saleDate (`cession.ts:77`). The D8 knob cannot reorder across distinct sale dates.
- `lossRiskAbsent` provenance (N9): set at IMPORT. The importer writes `false` (`src/io/assemble.ts:202`); the completion's `OptionalFields` toggle changes it before commit (`src/components/import/OptionalFields.tsx:31-32`, Acknowledge « Pas de risque de perte (exception D19) »); `completion.ts:23` and `:29` persist it. After commit, imported lots are read-only (`design-etrade-import.md` §5.2). The runway shows the value and its provenance.
- `annualGrossIncome` default is `0` (`src/data/defaults.ts:12`); the engine fixture uses 60 000 (`src/engine/fixtures.ts:19`).
- `expectedStockGrowthPct` is stored as a FRACTION: the context form divides the typed percentage by 100 (`src/components/ContextForm.tsx:120`) (N12).
- FX: the Diagnostic converts each lot through `toReportedLot` (`src/fx/convert.ts:68`) into `views` (`src/components/Diagnostic.tsx:69`); `reported` (`:72`), `countOf` (`:73`), `convertedForeign` (`:74`), `notConverted` (`:75`). Reason strings: `REASON_D19_AMOUNT`, `REASON_D19_BUDGET`, `REASON_UNAVAILABLE`, `REASON_CONFLICT`, `REASON_PENDING`, `REASON_FUTURE_DATE` (`src/fx/convert.ts:16-23`).
- Session day: `App` owns one `fx.todayIso` fixed at mount (`src/App.tsx:36-40`).
- Stack: `react` ^19.3.1 (`package.json:15`); `react-is` installed at 17.0.2; `package-lock.json:2878` pins a transitive `react-is ^17.0.1`.

### 2.2 Re-checked in attempt 1.4

`validate.ts:57`, `:118-122`; `cession.ts:21`, `:30-35`, `:39`, `:76-96`; `year.ts:27-28`, `:59`; `OptionalFields.tsx:31-32`; `completion.ts:23`, `:29`; `assemble.ts:202`; `ContextForm.tsx:120`; `convert.ts:16-23`; `domain.ts:61`; `api.ts` interfaces (`YearTaxResult` at `:110`, its cession fields at `:131-132`); `portfolio.ts:66-79`.

### 2.3 Recorded facts (constats) and their resolution

- **C1 Recharts absent from the code** (not in `package.json`, not in `node_modules`); required by SPEC (`SPEC.md:56`, `:240`, `TODO.md:15`). Resolution: installed in wave 3, pinned (R14).
- **C2 `lotOrdering` not implemented** (only `SPEC.md:117-118` and this document). Resolution: `schedule.ts` in wave 1, `RunwayParams.ordering` (session parameter, §3.1), not a scenario config (§11).
- **C3 Rules parser is strict** (`src/config/parseTaxRules.ts:167`, `src/config/fields.ts:35`). Resolution: the optional `runwayDefaults` block gets a type, a parser block and a parser test in wave 1 (§8.3).

## 3. Contract

### 3.1 Types (`src/runway/types.ts`, pure)

```ts
export type Ordering = "fifo" | "lowAcquisitionFirst";            // D8: orders lots that share a sale date (R6)
export type Strategy = "regular" | "waitLiquidateAll" | "waitThenCapped";

export interface RefreshInput {
  annualVestValueEur: number;            // EUR of VEST value per year (shares x vest price). Ordre de grandeur (H32). 0 = none.
  vestsPerYear: 1 | 2;                   // H33 cadence
  referencePricePerShare: number;        // H42: the vest price of the first refresh year (CGP input)
}

export interface RunwayParams {
  targetAnnualAcquisitionGain: number;   // D3 planning cap: 0 < target <= rules.legalThreshold; default = legalThreshold
  ordering: Ordering;
  refresh: RefreshInput;
  horizonYears: number;                  // integer 1..15 (H41)
  waitYears: number;                     // integer 0..horizonYears-1 (H41)
  sessionDayIso: string;                 // App's fx.todayIso (single clock)
}

// Two DIFFERENT objects per lot (N1). The engine copy is the only lot ever given to simulatePlan.
export interface EngineLot {
  lot: Lot;                              // the dossier lot EXACTLY as stored (original soldShares), or a synthetic refresh RsuLot
  origin: "dossier" | "refresh";
}
export interface LedgerEntry {           // display only; never read by the engine
  lotId: string;
  heldShares: number;                    // shares − soldShares (ENGINE copy, original) at the start
  soldProjected: Record<number, number>; // year → shares the schedule sells in that year
  remainingAtEnd: number;                // heldShares − Σ soldProjected
}

export interface SaleTranche {
  lotId: string;
  label: string;
  year: number;
  saleDate: string;                      // ISO
  shares: number;                        // rounded DOWN to 1e-6 (§5)
  fractionOfHeld: number;                // shares / LEDGER held at the start of that year
  reason: "cap" | "sellable" | "waiting" | "perTypePolicy" | "refreshWindow";
}

export interface D19YearDisplay {        // per YEAR (N2): not per tranche
  salaryGain: number;                    // = engine cessionSalaryGain (after loss netting), verified by RW-19
  pfuGain: number;                       // = engine cessionPfuGain, verified by RW-19
  budgetUsed: number;                    // re-derived with the exported helpers (§3.7)
  exceptionTranches: number;             // count of the year's tranches on which the lot-level exception applies
  basis: "acquisition" | "h20";          // the D19 base used (H20)
}

export interface StrategyYear {
  year: number;
  row: "computed" | "stockOnly";         // R11 (§3.4)
  // Cap channel (YearTaxResult fields; null when stockOnly)
  acquisitionGain: number | null;
  capConsumed: number | null;
  overshoot: number | null;              // acquisitionGain − capConsumed (R6)
  // D19 channel (null when stockOnly)
  d19: D19YearDisplay | null;
  // Stock (derived from the LEDGER; no tax)
  blockedStock: number;                  // EUR: sellable qualified shares still held at year end × price path
  heldQualifiedEnd: number;              // shares held at year end (LEDGER)
  // Tax (null when stockOnly)
  householdTaxableBase: number | null;
  tmi: number | null;
  totalTax: number | null;
  frozenAssumption: boolean;             // D9
  tranches: SaleTranche[];
}

export interface StrategyResult {
  strategy: Strategy;
  engineSpan: { start: number; end: number };
  rowSet: { from: number; to: number };  // horizon ∩ engine span (R8): the rows of this result
  years: StrategyYear[];                 // exactly the rowSet, ascending
  computedYears: number;
  blockedYears: number;
  overshootYears: number;                // computed rows with overshoot > 0
  maxTmi: number | null;                 // over computed rows
  totalTaxHorizon: number;               // sum of totalTax over COMPUTED rows of rowSet (R8)
  residualHeldAtEnd: number;             // LEDGER shares held after the last horizon year (incl. unsold refresh, R9)
  pendingCsgCarry: number;               // carry still pending after the last row of rowSet (0 when the N+1 row is inside rowSet)
  ledger: LedgerEntry[];
}
```

### 3.2 Pure functions (signatures)

```ts
// schedule.ts
export function targetRoomFor(target: number, priorRealizedQualifiedGain: number): number;   // max(0, target − prior)
export function buildSchedule(lots: readonly EngineLot[], params, rules, ctx, strategy): { tranches: SaleTranche[]; ledger: LedgerEntry[] };
// Greedy per year y in the schedule window; the candidate order is (saleDate, ordering key, id) (§5, R6).
// Qualified RSU: shares = roundDown(min(LEDGER held, room / base), 1e-6). Per-type lots (ESPP H36a, non-qualified RSU H36b)
// sold WHOLE in their first sellable year, outside the cap, under EVERY strategy (R10).
// Wait (waitLiquidateAll, waitThenCapped) applies to QUALIFIED RSU only.

// ledger.ts (display only)
export function openLedger(lots: readonly EngineLot[]): LedgerEntry[];   // heldShares = shares − soldShares (ENGINE copy)
export function recordSale(ledger: LedgerEntry[], lotId: string, year: number, shares: number): LedgerEntry[];   // pure

// refresh.ts
export function refreshLots(input: RefreshInput, params, rules): EngineLot[];   // §3.3; grants for start+1 .. start+horizon−2

// d19.ts (N2: display re-derivation; calls exported helpers only)
export function d19YearDisplay(input: SimulationInput, year: number, resolve: RulesResolver): D19YearDisplay;   // §3.7

// project.ts
export function projectStrategy(lots: readonly EngineLot[], params, rules, ctx, strategy, resolveRules): StrategyResult | RunwayError;
// 1. validationError on the EUR views (R12, FATAL): non-null → RunwayError, no projection.
// 2. schedule (buildSchedule) on the LEDGER; tranches → SaleEvent (salePricePerShare = price path).
// 3. simulatePlan on { lots: ENGINE copies (original soldShares), sales: tranches ONLY, context, horizonStartYear: start }.
//    A throw from the engine (sale cap, unknown lot, ...) → RunwayError, never a number (ANTI_PATTERNS #22).
// 4. rowSet = horizon ∩ engineSpan; rows read YearTaxResult (R6) and d19YearDisplay (N2). NEVER calls computeYear.
export function compareStrategies(...): (StrategyResult | RunwayError)[];   // [regular, waitLiquidateAll, waitThenCapped]
export function adviceOf(results, lots): AdviceSummary;                     // keys only
```

Price path (H31): `price_y = base × (1 + g)^(y − start)`, with `g` the FRACTION from ClientContext (N12: `expectedStockGrowthPct` stored as a fraction, `ContextForm.tsx:120`; a 5 % growth is stored as 0.05). `base` = `currentPricePerShare` for dossier lots; the H42 reference for refresh lots (§3.3). A sale and a vest of the same year share one price.

### 3.3 Refresh semantics (sale window N4, basis and reference B3)

- **Basis is the VEST price.** A refresh lot's qualified basis at sale is `min(vest, sale)` (`gains.ts:17`); on a rising path the basis is the vest price and the acquisition gain is `shares × vest` (probe: 600 sh, vest 200, sold at 220.5 → 120 000, not 132 300).
- **The cap is consumed at SALE.** `capRemainingFor` is per SALE year (`gains.ts:6`). The typed amount is the VEST value of new grants, not the yearly gain profile: a vest lands in the cap in the year it is SOLD.
- **Sale window (N4, R9).** Grants for vest years start+1 … start+horizon−2 (at most one grant per year per `vestsPerYear`). Each refresh share is eligible from 1 January of the year AFTER its vest (convention H43) and must be sold by the last horizon year (start+horizon−1). A share unsold at the horizon end is residual (`residualHeldAtEnd`). With this window every sale is inside the horizon, so the engine span end is at most start+horizon (§3.4).
- **Refresh D19 gain.** Each refresh sale has a capital gain `(sale − vest) × shares` above the vest basis; it routes through D19 like any RSU lot. `lossRiskAbsent` is `false` for synthetic lots, so the exception is inactive for them (§3.7).
- **Reference price (H42).** ONE input: `referencePricePerShare`, the vest price of the first refresh year. Default: the median `currentPricePerShare` over the dossier's RSU lots, flagged « prix de référence du renouvellement : valeur comptable médiane, modifiable ». Vest price of year y = reference × (1 + g)^(y − start).
- Refresh lots are qualified RSU (H30), NOT persisted in the dossier, never shown as dossier lots (tag « renouvellement (ordre de grandeur) »).

### 3.4 Projection: copies, ledger, row set, span and validation

- **Two lot objects (N1, R3).** The ENGINE copy of each dossier lot is the stored lot unchanged (original `soldShares`). It is the only lot given to `simulatePlan`. The LEDGER (`openLedger`, `recordSale`) tracks projected sold shares per lot per year for the schedule and the display. The schedule reads held shares from the LEDGER, which starts at `shares − soldShares` of the ENGINE copy.
- **Why not one object.** Writing projected sales into `soldShares` of the engine copy would make `validate.ts:118-122` count them twice (the cap is `shares − soldShares`), and it would change `cession.ts:33` (the budget's remaining share) and `year.ts:59` (the non-qualified vest gain). Probe (review): accumulating `soldShares` to the projected total makes `simulatePlan` throw and corrupts the budget and the vest gain. Oracle RW-18.
- **Held shares (R4).** The dossier's `portfolio.sales` are never replayed: their tax is already in `soldShares`, `realizedGains` and `performanceBudgetConsumed`. Replaying them double counts the tax. Oracle RW-15.
- **Schedule never exceeds held (RW-16).** Per lot, `Σ tranches.shares ≤ heldShares + 1e-6`. The engine throws on a violation; the UI shows the error, not a number.
- **Row set (N3, R8).** Let `span = [start, end]` from `horizonOf` (`simulate.ts:34-42`) and `horizon = [start, start + horizonYears − 1]`. The rows of a result are `rowSet = [max(start, span.start), min(horizonEnd, span.end)]` (the N+1 year `span.end` is a row ONLY when it is inside the horizon).
  - Row inside the engine span: `row = "computed"`; tax, TMI and D19 come from the engine and `d19YearDisplay`.
  - Row after the engine span but inside the horizon: `row = "stockOnly"`. These rows exist only if `span.end < horizonEnd`. Such rows show the LEDGER stock and « — » for every tax field; the chart has no bar.
  - `totalTaxHorizon` = Σ totalTax over COMPUTED rows of `rowSet` (the N+1 row is included when it is inside the horizon). `maxTmi` and `overshootYears` read computed rows only.
  - `pendingCsgCarry` = the carry still pending after the last row of `rowSet`; it is 0 when the N+1 row is inside `rowSet` (its deduction is then realised in that row).
  - No tax formula is computed outside the engine (the stock metrics are count × price, not tax).
- **Validation (R12).** `validationError` on the EUR views runs first (§7.2 classes). Sale-level errors come from `simulatePlan` (they throw) and become a `RunwayError`.
- **Frozen rules (D9).** Years beyond the ruleset use `rulesForYear`; `frozenAssumption` per row.

### 3.5 Strategies, precedence and the D19 reading (N5)

- A « vente régulière dès l'année 1 »: `waitYears = 0`, greedy capped, from the session year.
- B1 « attente puis liquidation »: the QUALIFIED RSU lots wait `waitYears`, then all sellable qualified lots are sold in one year with the room IGNORED (H40). Cap channel: overshoot = stock − room in that year. D19 channel per §3.7.
- B2 « attente puis rythme plafonné »: the qualified RSU lots wait, then the capped greedy. Cap channel: years where sellable qualified stock stays held (blocking).
- **Precedence (N5, decided):** the per-type policy WINS. ESPP (H36a) and non-qualified RSU (H36b) lots are sold whole in their first sellable year under EVERY strategy, including B1 and B2. The wait is a qualified-RSU device. Rationale: H36a/H36b are the D19-motivated per-type policies; overriding them under the waits would make the D19 channel of those lots depend on a cap-motivated choice. Oracle RW-23: B1 with an ESPP lot sells it in its first sellable year, not after the wait.
- Attribution: the over-cap fraction of a year is taxed by the CAP regime (salary base with its 10 % deduction and the activity levies; RW-10), NOT by D19. D19 governs the sale-gain routing (PFU vs salary) (§3.7).
- Three columns on the same dossier and refresh; descriptive names only; no « recommandé » marker (ANTI_PATTERNS #21).

### 3.6 Metrics (R6)

- overshoot_y = `acquisitionGain − capConsumed` (`YearTaxResult`, `api.ts:110`). Derived, no engine change.
- blockedStock_y = Σ over sellable qualified lots of `heldQualifiedEnd_y × price_y` (LEDGER). Stock metric, no tax.
- blockedYears, overshootYears, maxTmi, totalTaxHorizon, residualHeldAtEnd, pendingCsgCarry: reads or sums over `rowSet`.

### 3.7 D19 display per year (N2, N9)

- **Source (decided).** The engine's per-year D19 result is `cessionSalaryGain` and `cessionPfuGain` in `YearTaxResult` (`api.ts:131-132`), AFTER loss netting (H25). They are the engine's truth and are read directly.
- **Budget and exception.** `routeCessions` does not return `budgetUsed` or the exception flag. `d19YearDisplay` re-derives them with the EXPORTED helpers on the same synthesized input: for each sale in saleDate order (the same order as `routeCessions`, `cession.ts:77`), `gain = capitalGainOnSale(...)`, `budgetLeft = performanceBudgetLeft(lot, consumedSoFar, rules)`, `split = cessionRegimeOf(lot, sale, gain, budgetLeft, rules)`; `budgetUsed` = Σ `split.budgetUsed` of the year; `exceptionTranches` = count of the year's sales with `lot.lossRiskAbsent === true && holdingExceeds(lot.availableFromDate, sale.saleDate, riskLossHoldingYears)`.
- **Zero engine diff, zero new tax math.** The re-derivation calls shipped functions only; its loop is the 12-line sequence of `routeCessions`, not a formula.
- **Agreement oracle (RW-19).** The re-derived `salaryGain` and `pfuGain` sums (after `netCessionLoss`, as `simulate.ts:82` does) equal the engine's `cessionSalaryGain` and `cessionPfuGain` of the year, within 0.005.
- **Per YEAR, not per tranche (N2).** A per-year result cannot be split per tranche without re-deriving the whole loop; the display is per year. The exception is therefore a COUNT of the year's tranches, not a per-tranche claim.
- **Basis (H20).** `basis` is `h20` when the lot's `financialPerformance` is null (the engine default = acquisition gain, H20); otherwise the stored value. Shown on the row.
- **Provenance of `lossRiskAbsent` (N9).** Set at import: the importer writes `false` (`assemble.ts:202`); the CGP may toggle it in the completion form before commit (`OptionalFields.tsx:31-32`); `completion.ts:23,29` persists it; read-only afterwards. The D19 line of each row shows the value and the origin « import » or « saisi à l'import ».
- **What the D19 channel shows per strategy:** budget used per year, PFU part, salary part, exception count, basis. The H20 budget (multiple × acquisition gain, H29) is the reason the salary channel is small for most RSU: the budget is the engine's figure.
- **The thesis (B4 of rev 3, kept).** Under a declared exception the wait can be cheaper or dearer; the teaching thesis is scoped to the cap dimension and the D19 channel is shown beside it. Probe values (review, lossRiskAbsent = true as a what-if): 2026 sale 201 419,85 vs 2029 sale 171 236,53 (whole gain PFU); H36a on a zero-discount ESPP: 57 336,53 (salary) vs 31 400,00 (PFU route).

## 4. Cap room, the formula, the ordering and the tax (B2 of rev 3, W1, N6)

### 4.1 The formula

`room_y = max(0, target − priorRealizedQualifiedGain(y))`, with `priorRealizedQualifiedGain(y)` = Σ `ClientContext.realizedGains[y].qualifiedGain` + the qualified base of the runway's own earlier sales in y (accumulated by the greedy).

Why the prior: the engine's room is `legalThreshold − prior` (`capRemainingFor`, `gains.ts:6`). Target ≤ legal does NOT make the overshoot zero. Probe (review): realized 100 000 + base 300 000 with the room ignoring the prior gives `capConsumed` 200 000, `overCap` 100 000, total 137 219,85. With the room of this section: room 200 000, base 200 000, `overCap` 0 (RW-14).

### 4.2 Invariant

Strategy A (greedy, `waitYears = 0`) has `overCapGross = 0` in every computed year, PROVIDED the greedy uses `room_y` (RW-3, RW-14).

### 4.3 The cap split is order-invariant; the tax is not (W1)

- The engine consumes the room sale by sale in saleDate order (`year.ts:27-28`, `allocateSales`; `splitAgainstCap`, `gains.ts:26`): `withinCap_i = min(base_i, remaining_i)`.
- Proved: Σ_i withinCap_i = min(Σ_i base_i, room_y) for any order. The cap split (`capConsumed`, `overCapGross`) of a year is order-invariant.
- The year's TAX is not: the D19 routing depends on the sale order (budget consumed in saleDate order, `cession.ts:77-88`) and on the lots' bases (vest vs sale). The runway never teaches D8 as tax-neutral; the ordering control carries the notice « l'ordre change l'impôt de l'année (routage D19), pas le plafond ».
- Probe numbers (oracle RW-2, §9.1): the RW-2 fixture in 2026, FIFO (L1 first) gives tax 118 119,85; low-acquisition-first (L2 first, then L1) gives 187 519,85. Both have the same base 300 000 and the same `capConsumed` 300 000; the difference is the D19 gain of L2 (sale 300 above its vest 100).

### 4.4 Harness (how the probes are reproduced)

- Before wave 2 the harness is a throwaway Node/Vitest script under `src/runway/__harness__/` (not committed) that calls `simulatePlan` from `src/engine/simulate.ts` on the RW fixtures of §9 with the placeholder scale (the same scale as the engine tests). Its output is the probe table; the wave-2 RW tests replace it as the source of expectations.
- The harness uses the engine copies with ORIGINAL `soldShares` only (N1).

## 5. Ordering, date interaction, fractioning, rounding (N6, N7, W5)

- **Sort key (R6).** The schedule's candidate order for a year is `(saleDate, ordering key, id)`, where `ordering key` = `(availableFromDate, id)` for FIFO and `(vest price asc, availableFromDate, id)` for low-acquisition-first.
- **Consequence (N7).** The engine orders by saleDate, then by input order on ties (stable sort, `year.ts:27-28`). Two lots with distinct sale dates keep their date order under both orderings: the knob orders only the lots that share a sale date. Sale date = max(availableFromDate, floor) (H34), so any lot available before the session day shares the floor date, and the knob matters among those.
- **Oracle (N7).** L1 vest 100, availableFromDate 2026-12-15 (after the session day); L2 vest 300, availableFromDate 2026-11-30. Low-acquisition-first would prefer L1 for room; but L2's sale date (2026-11-30) precedes L1's (2026-12-15), so L2 consumes the room first in BOTH orderings and L1 is sold on its own date. The test asserts identical tranches under FIFO and low-acquisition-first.
- Qualified RSU shares: `roundDown(min(LEDGER held, room / basePerShare), 1e-6)` (W5). A lot with `basePerShare = 0` consumes no room and is sold whole (guard).
- Per-type lots (H36a, H36b): whole, first sellable year, outside the cap, under every strategy (R10).
- Refresh shares: integers rounded DOWN (H39).

## 6. Out of scope (boundary, binding)

- Comparator D6 and rebound-rate solver (Module 3); the scenario comparator and the named scenarios (Module 4, which REUSES `buildSchedule`, `projectStrategy`, `compareStrategies`, not the UI) (R15).
- D10 ESPP recurring plan: OUT (R15). The dossier's ESPP lots are projected as they stand.
- PDF/print sheet (D14); Module 1 changes; the concentration pipeline chart.
- Persistence of runway parameters (session state only).
- PER and any product catalogue (SPEC Out of scope); sales tax on ESPP market value vs purchase; other jurisdictions; carry-forward of capital losses (H8).
- Real-time price feeds (ANTI_PATTERNS #23).
- ONE calendar per session (R15).

## 7. UI shape (`src/components/Runway.tsx`)

### 7.1 State and wiring
- Parameters live in `App` (like the portfolio, `App.tsx:36-40`); a tab switch does not reset them. `Runway` receives `portfolio`, the EUR views (`toReportedLot`), `fx.todayIso`, and the parameter state. It never calls a `Portfolio` mutator (R1).

### 7.2 Layout and validation classes (N10)
1. Header: kicker « Module 2 », title « Calendrier de cession » (the tab keeps « Runway »), deck « Ordre et fractions de cession sous le plafond de {legalThreshold} € » (read from `rules.legalThreshold`, N11).
2. Inputs (always visible, 5 fields): renouvellement annuel (EUR de vest, « ordre de grandeur »), vests par an (1 / 2), prix de référence du renouvellement (H42), cible annuelle (default = legal, ≤ legal), ordre des lots (FIFO / faible gain d'acquisition d'abord, with the R6 notice).
3. Folded « Hypothèses avancées » (`<details>`, closed): horizon (H41), attente (H41), vest dates (H33), price growth (read-only, fraction shown as %), the rules year and frozen flag. Each default shows its hypothesis id and « valeur par défaut, modifiable ».
4. **FATAL classes (no projection; an error line, no number):** every string `validationError` returns (lot checks: integer shares, `soldShares` range, ISO dates, finite prices, D19 field checks, duplicate ids; context checks: `householdParts`, `annualGrossIncome < 0`, `esppExcludedFromGrossIncome` mismatch, realized-gain year and finiteness, `capitalGainsOptionByYear` values; horizon integer), and any `simulatePlan` throw (sale cap, unknown lot, sale before availability).
5. **FLAGGED classes (projection runs):** `annualGrossIncome = 0` → « revenu hors RSU non renseigné : TMI indicatif » next to the TMI; non-simulated lots → « {n} lot(s) non simulé(s) : {reason} » with the reason from `convert.ts:16-23` (N11); default hypotheses (§8.4) as captions.
6. Summary zone (always visible): the calendar table for the selected strategy (per lot, fraction sold per year, from the LEDGER), then the strip (blocked years, overshoot years, TMI max over computed rows, total tax over computed rows, computed range, D19 totals per strategy).
7. Chart (Recharts, §7.3): acquisition gain per computed row, the selected strategy. Stock-only rows are gaps. The same values in the table below (UX_PRINCIPLES:70).
8. Per-row detail folded (`<details>` per row, closed): the cap channel, the D19 channel (§3.7), taxable base, TMI, IR, PS, levies, CEHR, total, net proceeds, frozen flag. Stock-only rows show the stock and « — » for tax.

### 7.3 Chart (Recharts, N11, W9)
- RECHARTS 3.11.3 (pinned exact, R14), the SPEC stack. Installed in wave 3 (§8.5).
- `OvershootChart.tsx` wraps a `BarChart`: one `Bar` per computed row (acquisition gain of the selected strategy). `ReferenceLine` at `rules.legalThreshold` in oxblood, 1.5 px, label « Plafond {legalThreshold / 1000} k€ » read from the rules (N11, no hard-coded parameter). `ReferenceLine` at the target in ink, dashed (DS §2.5: oxblood is the only threshold colour). `isAnimationActive={false}` (ANTI_PATTERNS #16).
- DS §2.5 value labels (N11): inside the bar top in paper colour when the bar is tall enough, otherwise above in ink; Newsreader `tabular-nums`; x labels Franklin 12 px uppercase; horizontal grid only, `stroke` hair, dashed `2 4`.
- Accessibility: a wrapper `div` with `role="img"` and an `aria-label` that states the values.
- Size: production uses the responsive container; tests pass explicit `width`/`height` (jsdom, §9.6).

### 7.4 Read-only and non-advice
- The module displays and never writes. Caption: « Simulation indicative des cessions possibles sous les paramètres saisis. Ce n'est pas une recommandation : le CGP décide. » The banner stays global (`DisclaimerBanner`).
- An invalid parameter or a FATAL class shows a French error line and disables the projection (ANTI_PATTERNS #22).

### 7.5 Copy rules and the lots' own hypotheses (N8)
- French only; amounts via `Amount` (tabular); fractions as « 75 % ».
- Forbidden verbs: « il faut vendre », « je recommande », « meilleure option », a « recommandé » badge (ANTI_PATTERNS #21). Use « ordre possible », « fraction plafonnée », « stock bloqué ».
- Every figure carries its basis: rules year, frozen flag, refresh « ordre de grandeur », ordering « heuristique », each editorial default as a hypothesis (H33, H36a, H36b, H41, H42).
- **N8 (wave-3 requirement):** the runway's figures inherit the dossier's own defaults. Each scheduled dossier lot shows its own `hypotheses` entries (`LotCommon.hypotheses`, `domain.ts:61`) as captions, with the fiscal ones named, and the summary counts the fiscal hypotheses that feed the scheduled lots. A link opens the lot's entry in the completion view or the Diagnostic.

## 8. Code shape, reuse ladder, configuration, hypotheses

### 8.1 Reuse ladder

| Need | Reuse (exists) | New |
|---|---|---|
| Tax of a projected year (IR, PS, CEHR, D19, CSG carry) | `simulatePlan` (`simulate.ts:78`) | none |
| Engine span | `horizonOf` (`simulate.ts:34-42`) read by the runway | none |
| Validation | `validateSimulationInput` inside `simulatePlan`; `validationError` (`portfolio.ts:66`) on the EUR views | none |
| Qualified basis and D19 gain | `qualifiedBase` (`gains.ts:21`), `capitalGainOnSale` (`gains.ts:48-56`) | none |
| D19 per-year display | `routeCessions` (`cession.ts:76`) for the sums; `holdingExceeds`, `performanceBudgetLeft`, `cessionRegimeOf` (exported) for budget and exception | `d19.ts` (the 12-line loop over exported helpers, §3.7) |
| Engine room of a year | `capRemainingFor` (`gains.ts:6`) | none |
| Planning room | `targetRoomFor` (§4.1) | `schedule.ts` |
| TMI | `marginalRate` (`household.ts:42`) | none |
| Frozen rules | `rulesForYear` (`resolveRules.ts:80`) | none |
| EUR views | `toReportedLot` (`convert.ts:68`), the Diagnostic's `views` (`Diagnostic.tsx:69`) | none |
| Calendar | none | `schedule.ts`, `ledger.ts` |
| Refresh lots | none | `refresh.ts` |
| Overshoot, blocking, aggregates | none (derived from YearTaxResult) | `project.ts`, `compare.ts`, `advice.ts` |
| Bar chart | Recharts 3.11.3 (wave 3) | `OvershootChart.tsx` |
| UI | `Callout`, `Amount`, `DisclaimerBanner`, the tab shell | `Runway.tsx`, `runway/*` |

The engine and `usePortfolio` are untouched. Rates only from the JSON (ANTI_PATTERNS #18 spirit).

### 8.2 File tree (new)
- `src/runway/types.ts`, `schedule.ts`, `ledger.ts`, `refresh.ts`, `d19.ts`, `project.ts`, `compare.ts`, `advice.ts` (+ `.md`, `.test.ts`); `src/runway/__fixtures__/rwFixtures.ts` (+ `.md`).
- `src/components/Runway.tsx` (+ `.md`, `.test.tsx`); `src/components/runway/OvershootChart.tsx`, `YearDetail.tsx`, `CalendarTable.tsx`, `D19Channel.tsx` (+ `.md`).
- `package.json` and lockfile: wave 3 only.

### 8.3 `runwayDefaults` in the rules JSON (D15, W4, N13)
- OPTIONAL key: `"runwayDefaults": { "horizonYears": 10, "waitYears": 3, "vestDates": { "1": ["06-15"], "2": ["03-15", "09-15"] } }` in `tax-rules-2026.json`, a `RunwayDefaults` type in `src/types/rules.ts`, and an optional parser block in `parseTaxRules.ts` (strict parser, C3).
- **Precedence (N13).** A PRESENT key wins. An ABSENT key falls back to the built-in copy of the same values in code. The built-in copy is a fallback for an absent key, not a D15 constant: changing the JSON changes the runway without a code change.
- Values are CGP-editorial, not tax law (D15b). `schemaVersion` stays 1 (D15 deviation, §11).

### 8.4 Hypotheses (JSON ids continue from H29)
- H30 Refresh lots are qualified RSU; the cap applies at sale, no salary at vest (D1). [CGP] Pending.
- H31 Price path: `price_y = base × (1 + g)^(y − start)`, `g` a FRACTION (N12: 0.05 = 5 %), `base` = `currentPricePerShare` (dossier) or H42 (refresh). [CGP] Pending.
- H31-FX The FX rate of each lot is held constant over the horizon; no FX projection (W6). [convention] Convention.
- H32 Refresh amount = VEST value of new grants per year, nominal, for the refresh window (N4). [CGP] Pending.
- H33 Vest cadence and dates: 1 vest per year on 15 June, or 2 on 15 March and 15 September. [CGP] ACCEPTED (Q2).
- H34 Sale date of a tranche = max(availableFromDate, floor); floor = the session day in the session year, else 1 January. [convention] Convention.
- H35 Years beyond the ruleset use the frozen ruleset (D9). [SPEC D9]
- H36a ESPP lots: sold whole in their first sellable year under EVERY strategy (R10, N5); D19 routing unchanged. [CGP, declared policy D8] ACCEPTED (Q3).
- H36b Non-qualified RSU lots: as H36a. [CGP] ACCEPTED (Q3). Separate so each can change alone.
- H37 ClientContext constants across years. [engine]
- H38 Planning room of year y = `targetRoomFor` (§4.1); engine room = legal − prior (H15). [engine + runway]
- H39 Shares: refresh lots integers rounded DOWN; dossier qualified sales rounded DOWN to 1e-6 (W5). [H]
- H40 Strategy B1 ignores the target: the pedagogical overshoot, labelled. [pedagogy]
- H41 Horizon 10 years, wait 3 years. [CGP] ACCEPTED (Q2).
- H42 Refresh reference price: ONE explicit CGP input; default = median `currentPricePerShare` of the dossier's RSU lots. [CGP] Pending.
- H43 A refresh share is eligible from 1 January of the year after its vest (N4). [convention] Convention.

Status of the rest: `pending`, « planner assumption, CGP to validate » for H30, H32, H42; « convention » for H31-FX, H34, H39, H40, H43. None changes a tax rule. H35, H37, H38 restate existing engine behaviour.

### 8.5 Packages (W8, wave 3)
- `recharts@3.11.3`, exact pin. Its peer range (`react`, `react-dom`, `react-is`: `^16–^19`) includes React 19 and the installed `react-is` 17.0.2, so npm forces no change.
- `react-is`: the check is in wave 3 (install, full suite). A bump to 19 is needed only if the suite fails (§13 Q4).
- Bundle: no `manualChunks` (decision recorded; revisit if the build warns).

## 9. Test strategy (hand-computed, design-tax-engine §6 discipline)

Naming: `RW-n`. Fixtures reuse `src/engine/fixtures.ts` (CTX: single, 1 part, grossOther 60 000 → salary base 54 000; placeholder scale; `annualGrossIncome` 60 000). Tolerance 0.005. Each RW fixture fixes its dates: lot vest `2025-06-15`, sellable as stated, session `2026-11-30`, default horizon 10 (2026–2035).

Scale (placeholder): IR(54 000) = 9 303.99; IR(93 800) = 22 258.52; IR(204 000) = 68 323.84; IR(294 000) = 108 823.84; IR(104 000) = 26 440.52.

### 9.0 Harness (N6)
The probes of the review are reproduced by a throwaway script (§4.4) that runs `simulatePlan` on the fixtures below with ORIGINAL `soldShares`. Wave 2 replaces it by the RW tests. The probe table is quoted, not re-run, in this document.

### 9.1 Schedule and ledger (pure, no tax)
- **RW-1 FIFO, one lot, cap binds, no prior.** Qualified RSU, 2 000 sh, vest 200, sale price 200 (growth 0), sellable 2026-01-01, target 300 000, prior 0. 2026: room 300 000, base/share 200 → 1 500 sh (fraction 75 %). 2027: 500 sh, base 100 000.
- **RW-2 ordering changes the calendar, the cap split and the tax differently.** L1 1 000 sh vest 300; L2 1 000 sh vest 100; both sellable 2026-01-01 (sale date = the session floor 2026-11-30, H34, so the knob applies); sale price 300; target 300 000; prior 0. FIFO: 2026 sells L1 1 000 sh (base 300 000), room exhausted. Low-acquisition-first: L2 1 000 sh (base 100 000), then L1 with room 200 000 → 666.666666 sh (rounded DOWN, 1e-6). Both: base total 300 000; engine `capConsumed` 300 000. **Tax 2026: FIFO 118 119.85 vs low-acquisition-first 187 519.85** (probe; 118 119.85 equals RW-8 because the base and the gains coincide). Assert the two tax values and the identical `capConsumed`.
- **RW-3 strategy A never overshoots (with the prior).** RW-1 and RW-2 lots, prior 0: `overshoot = 0` every computed row.
- **RW-4 waiting then liquidating (B1).** RW-1 lot, waitYears 3: one tranche of 2 000 sh in 2029 (the convention H34 date of the first post-wait year); overshoot = 400 000 − 300 000 = 100 000 in 2029; room ignored (H40).
- **RW-5 blocking (B2).** Lot 2 000 sh vest 200 sellable 2026-01-01, waitYears 3, target 300 000, prior 0. Sales: 2029 1 500 sh (room 300 000), 2030 500 sh. Blocked (LEDGER, × 200): 2026 400 000; 2027 400 000; 2028 400 000; 2029 100 000; 2030 0. blockedYears = 4.
- **RW-13 per-type policy under the regular strategy (R10).** An ESPP lot and a non-qualified RSU lot, sellable 2026-03-01, 1 000 sh each, price 150: both sold WHOLE in 2026 (fraction 100 %), no cap room consumed. Changing H36a alone leaves H36b unchanged.
- **RW-23 per-type policy under B1 (N5).** The RW-4 lot plus an ESPP lot (sellable 2026-03-01, 1 000 sh, price 150) and waitYears 3 under B1: the ESPP lot is sold in 2026 (its first sellable year), NOT in 2029; the qualified lot waits to 2029 as in RW-4.
- **RW-15 held is D16; the dossier sales are not replayed.** A dossier lot `shares = 2 000`, `soldShares = 500`, one `portfolio.sales` entry of 500 sh: `heldShares = 1 500`. The schedule's tranches sum to 1 500 (never 2 000, never 1 000). The engine input's `sales` contains the schedule's tranches only.
- **RW-16 the schedule never exceeds held.** Every fixture and every strategy: `Σ tranches.shares ≤ heldShares + 1e-6` per lot. A planner bug that exceeds held makes `simulatePlan` throw; the test asserts the error reaches the UI as an error line (not a number).
- **RW-17 the LEDGER (N1, rewritten).** RW-5 under B2: the LEDGER's `soldProjected` is 1 500 in 2029 and 500 in 2030; `remainingAtEnd` is 0; `heldQualifiedEnd` is 2 000 in 2026–2028, 500 at the end of 2029, 0 at the end of 2030. The ledger is display only: no engine input reads it.
- **RW-18 the ENGINE copy is untouched (N1).** Same run as RW-17: the engine copy's `soldShares` stays at the dossier's original value (0) throughout, and the budget (`cession.ts:33`) and the vest income (`year.ts:59`) of the engine copy are identical to a run with no projected sales in the engine input. Probe: accumulating the projected total into `soldShares` makes `simulatePlan` throw and changes both; the test asserts neither happens.

### 9.2 Refresh (pure)
- **RW-6** annual VEST value 120 000 EUR, 1 vest/yr, reference 200, growth 0, window per §3.3: the vest of year y is sold in y+1 (600 sh); acquisition gain = 600 × 200 = **120 000** (not 132 300 at a 220.5 sale).
- **RW-7** rounding: annual 1 000 EUR, vest 300: floor(1 000 / 300) = 3 sh → vest value 900 EUR; shortfall 100 < 300.
- **RW-18b refresh basis = vest (B3).** Growth 10 %/yr: a refresh lot vested 2027 at 200, sold 2028 at 220: acquisition gain = shares × 200; D19 gain = shares × (220 − 200).
- **RW-24 refresh window (N4).** 1 vest/yr, horizon 10 (2026–2035): vest years are 2027–2034 (start+1 … start+horizon−2); the last sale is 2035; a grant of 2034 is sold in 2035, the last horizon year. No refresh grant is dated 2035 or later.

### 9.3 Projection (engine reuse, hand tax)
- **RW-8 regular, 2026, one tranche of RW-1 (1 500 sh, base 300 000, sale = vest, D19 gain 0), prior 0.** withinCapGross 300 000 at room 300 000; withinCapTaxable 150 000; overCap 0. salaryBase = 60 000 × 0.9 = 54 000; household taxable 204 000 → ir = IR(204 000) − IR(54 000) = **59 019.85**; ps = 300 000 × 0.186 = **55 800.00**; RFR 360 000 → cehr = 0.03 × 110 000 = **3 300.00**; totalTax **118 119.85**; csgDeductibleCarry 2027 = 0.068 × 150 000 = **10 200.00**. TMI on 204 000 = 45 %.
- **RW-9 regular, 2027, 500 sh (base 100 000), carry-in 10 200.** taxable = 54 000 + 50 000 − 10 200 = 93 800 → ir = IR(93 800) − IR(54 000) = **12 954.53**; ps = **18 600.00**; cehr 0; totalTax **31 554.53**; TMI **41 %**.
- **RW-10 B1 overshoot year (2029).** RW-4 lot, no other sales: base 400 000, withinCap 300 000, overCap 100 000 (the design-tax-engine T2 case): ir 99 519.85, ps 55 800 + activity 19 700, cehr 6 300, **totalTax 181 319.85**; TMI 45 %. Overshoot 100 000 = acquisitionGain − capConsumed. The over-cap part is taxed by the CAP regime (§3.5).
- **RW-14 the prior realized gain (B2 oracle).** RW-1 lot with `ClientContext.realizedGains = [{year: 2026, qualifiedGain: 100 000, capitalGains: 0}]`: room 2026 = 200 000; base 200 000; engine `capConsumed` 200 000; `overCap` 0. The failure this prevents (probe): base 300 000 gives overCap 100 000 and total 137 219.85.
- **RW-19 D19 agreement (N2).** On RW-1 and RW-4 and the RW-2 low-acquisition fixture: the re-derived `salaryGain` and `pfuGain` per year, after `netCessionLoss` (as `simulate.ts:82`), equal the engine's `cessionSalaryGain` and `cessionPfuGain` of the same year within 0.005. `budgetUsed` equals the sum of the consumed budget of the year's sales. `exceptionTranches` = 0 with `lossRiskAbsent` false.
- **RW-20 D19 probe values (§3.7).** With `lossRiskAbsent = true` (what-if): the 2026 sale 201 419,85 and the 2029 sale 171 236,53 (probe); H36a zero-discount ESPP: salary route 57 336,53, PFU route 31 400,00 (probe). Wave 2 re-runs these before they become expectations.

### 9.4 Aggregates and the row set (N3)
- **RW-1 totalTaxHorizon (default 10-year horizon, row set 2026–2028).** The engine span of RW-1 is `2026..2028` (last sale 2027 + 1): the N+1 row 2028 is inside the horizon, so it is a row. totalTaxHorizon = RW-8 + RW-9 + the 2028 row = 118 119.85 + 31 554.53 + (−1 020.00) = **148 654.38** (probe; the 2028 row is the N+1 CSG deduction, negative). `pendingCsgCarry` = **0**. The earlier figure 149 674.38 (rev 3) omitted the 2028 row and is withdrawn.
- **RW-25 the N+1 row excluded by the horizon.** RW-1 with `horizonYears = 2` (rows 2026–2027): the 2028 row is outside the horizon, so it is not a row; totalTaxHorizon = **149 674.38**; `pendingCsgCarry` = the N+1 deduction amount that falls outside (assert it equals the 2028 row's omitted deduction, −1 020.00, as a positive carry). This is the case R-f describes.
- **maxTmi (RW-1):** 45 % (2026). **overshootYears (RW-3, RW-5):** 0. **overshootYears (RW-4):** 1 (2029).
- **residualHeldAtEnd (RW-5 B2):** 0. **residualHeldAtEnd (RW-3):** 0.
- **blockedStock (RW-5):** 400 000 / 400 000 / 400 000 / 100 000 / 0 for 2026–2030 (price flat 200).
- **pendingCsgCarry (RW-8 horizon 2026–2028):** 0; the carry is realised in the 2028 row.
- **realizedGains (RW-14)** and **soldShares / LEDGER (RW-17, RW-18)**: §9.1 and §9.3.

### 9.5 Span, refresh window and the engine span (N4)
- **RW-22 (dossier-only lot, RW-5 fixture; last sale 2030-01-01).** Engine span = `2026..2031`. Rows: computed 2026–2031; stock-only 2032–2035 (`row = "stockOnly"`, tax null, no chart bar, excluded from `totalTaxHorizon`).
- **RW-21 (refresh, year-after sale, N4).** 120 000 vest per year, horizon 2026–2035, growth 0, reference 200: grants 2027–2034, each sold in the year after its vest (2028–2035, inside the horizon). Each sale year's acquisition gain = 600 × 200 = 120 000. The engine span end = **2036** (last sale 2035 + 1), so every row 2026–2035 is computed (no stock-only row). The probe variant (grants to 2035) gives span end 2037 and is EXCLUDED by the window of N4.
- **RW-23** precedence under B1 (§9.1).

### 9.6 Read-only, wiring, validation and UI
- **RW-11** no `usePortfolio` mutator in `Runway.tsx` or `src/runway/**` (grep: `addLot|updateLot|removeLot|commitImport|resetDemo|setClientContext` absent).
- **RW-12** the summary strings contain no forbidden verb (§7.5).
- **RW-26 FATAL vs FLAGGED (N10).** `annualGrossIncome = −1` → the FATAL error line and no projection; `annualGrossIncome = 0` → the FLAG « revenu hors RSU non renseigné », the projection runs.
- **UI (`Runway.test.tsx`):** empty dossier → « Aucun lot », no table, no chart; invalid target (> legal) → error line; `notConverted > 0` → « non simulé » with the reason string; the strip shows RW-5 / RW-4 counts; frozen flag on rows ≥ 2027; the hypothesis ids (H33, H36a/b, H41, H42) visible; each scheduled lot's own hypothesis captions present (N8); `<details>` closed by default; the chart wrapper has `role="img"` and `aria-label`; the chart test renders with explicit `width`/`height`.

### 9.7 Regression guard (no engine change)
Run unchanged: `src/engine/reference-t1-t7.test.ts`, `reference-t8-t13.test.ts`, `reference-t14-t16.test.ts`, `simulate.test.ts`, `portfolio.test.ts`, `validation.test.ts`, `arbitrations.test.ts`, `household.test.ts`, `src/io/assemble.test.ts`. Zero-diff check on `src/engine/`. Waves 1–2 keep `package.json` unchanged.

## 10. Risks, blast radius, rollback

- **R-a Fiscal semantics (advice).** The runway looks like advice. Mitigation: read-only caption, RW-12, no « recommandé », each figure's basis, each editorial default and each scheduled lot's own hypotheses shown (N8). Residual: the CGP may read the calendar as a plan (ANTI_PATTERNS #21, #28).
- **R-b Roughness of the refresh.** One typed VEST value drives the calendar; the cap is consumed at sale, so the year profile differs (§3.3). Mitigation: « ordre de grandeur », H32/H33/H42 visible, the window (N4), rounding H39.
- **R-c Cap room and ordering.** The room must include the prior (§4.1); the split is order-invariant and the tax is not (§4.3); the knob acts only within a sale date (§5). Mitigation: RW-2, RW-3, RW-14, the D8 notice.
- **R-d Frozen rules.** Years after 2026 use 2026 rules (D9); the placeholder scale (H13) makes every TMI approximate. Flag per row.
- **R-e Price path.** One path for sales and vests (H31) is a simplification; a flat or falling price changes the D19 routing and the basis cap. Stated in the detail panel.
- **R-f Trailing N+1 deduction (N3, rewritten).** What is excluded from `totalTaxHorizon` is the N+1 CSG DEDUCTION year when it falls OUTSIDE the horizon (RW-25): that row is not in the row set and its deduction is reported as `pendingCsgCarry`. When the N+1 row is inside the horizon it is included (RW-1: −1 020,00).
- **R-g Blast radius.** New files only; the tab wiring in `App.tsx`; one OPTIONAL JSON block with its type and parser; `package.json` and lockfile in wave 3. Zero engine diff. Rollback: revert the wave-3 commit (drops the dependency and the chart); revert the tab wiring; the JSON block is ignored once its type is removed.
- **R-h Data.** No dossier value is persisted; parameters are session state.
- **R-i Chart dependency.** Recharts adds bundle size; no `manualChunks` (decision). Only `OvershootChart.tsx` consumes it.
- **R-j D19 channel and the thesis.** Under a declared exception (or H36a on a zero-discount ESPP) the wait can be cheaper or dearer; the thesis is scoped to the cap dimension and the D19 channel is shown per row (§3.7). The lossRiskAbsent provenance is shown (N9).
- **R-k Stock beyond the engine span.** Stock-only rows; sums cover computed rows only; the summary states the computed range (RW-22).
- **R-l FX.** The FX rate is constant over the horizon (H31-FX); foreign unvested lots are « non simulé » with their reason (N11).
- **R-m Engine budget formula (noted, not changed).** `performanceBudgetLeft` multiplies by the remaining share of the ENGINE copy (pre-horizon `soldShares`) and subtracts the consumption in the horizon. The runway inherits this exactly and does not patch it; the engine's rule is the reference for every display.

## 11. Amendments to SPEC.md and deviations (pointers; SPEC is NOT edited here)

- D8 (`SPEC.md:117-120`): `lotOrdering` lives in the RUNWAY PARAMETERS (session), not in a scenario config. Ordering changes the calendar and the year's D19 tax; it does not change the cap split; it orders lots that share a sale date (§5). H36a / H36b are the declared per-type policies (R10).
- D3 (`SPEC.md:97-102`): the planner target satisfies `0 < target ≤ legalThreshold`; the planning room is `max(0, target − prior)` (§4.1); the engine's legal room is unchanged.
- D15 deviation (W4, N13, recorded): `runwayDefaults` is a new OPTIONAL key under `schemaVersion: 1`; a present key wins; the built-in copy is a fallback, not a constant (§8.3). Owner acceptance recorded with Q2.
- D16 (`SPEC.md`, held shares): the runway's held shares are `shares − soldShares` of the engine copy (R4).
- SPEC Constraints (`SPEC.md:56`) and stack (`SPEC.md:240`): Recharts stays, pinned (R14). No pointer needed.
- Module 2 wording (`SPEC.md:28-30`, `:289-291`): « années pour tout écouler » is the B2/A pair of strategies (§3.5), the overshoot is B1, and the D19 channel is shown per row (§3.7).
- D9 (`SPEC.md:121-123`): no change.
- D10 (ESPP recurring plan): out of scope for Module 2 (§6).

## 12. Ordered task list (waves, each green and committable)

- **Wave 1 — pure schedule, ledger, refresh, configuration (no UI, no dependency).** (1) optional `runwayDefaults` in the JSON, its type and the strict parser block, parser test for absent / present / invalid (W4, C3, N13); (2) `src/runway/types.ts`, `ledger.ts` + RW-17, RW-18 (ledger level); `refresh.ts` + RW-6, RW-7, RW-18b, RW-24; (3) `schedule.ts` with `targetRoomFor` and `buildSchedule` (sort key of §5) + RW-1, RW-2 (schedule level), RW-4, RW-5, RW-13, RW-23, RW-15, RW-16, the N7 date oracle; (4) fixture `src/runway/__fixtures__/rwFixtures.ts` + `.md` with the fixed dates of §9; `.md` companions.
- **Wave 2 — projection, D19 display, span and metrics (no UI, no dependency).** (5) `project.ts` (validation gate, engine copies, row set N3, span, stock-only rows) + `d19.ts` (N2) + RW-8, RW-9, RW-10, RW-14, RW-19, RW-20, RW-21, RW-22, RW-25 and the §9.4 aggregates; the harness of §4.4 is replaced by these tests; (6) `compare.ts`, `advice.ts`, RW-3, RW-26, the zero-engine-diff check (§9.7).
- **Wave 3 — UI and the only dependencies.** (7a) `npm install recharts@3.11.3` (exact pin); `react-is` only if the suite fails (§8.5, Q4); the full suite must pass; (7) `Runway.tsx` + `runway/*` (calendar from the LEDGER, strip, D19 channel per row, Recharts chart with DS §2.5 labels and colours, folded row detail, hypothesis captions and N8 lot captions, FATAL/FLAG lines, non-simulated reasons) + `Runway.test.tsx` (§9.6), RW-11, RW-12; (8) `App.tsx` wiring.
- **Wave 4 — close-out.** (9) `docs/design-runway.md` status to implemented; `DESIGN_SYSTEM.md:5` (« Recharts n'est pas encore dans package.json ») updated by the owner's workflow; CHANGELOG/TODO (owner's workflow).

Each wave is one commit when the owner asks; no push without its own authorization (AGENTS.md git rules).

Wave split check: waves 1 and 2 contain no dependency change and no UI. The dependencies enter ONLY in wave 3, with their only consumer. The `react-is` question (Q4) can stop wave 3 only; it does not affect waves 1–2.

## 13. Questions

Resolved: Q1 Recharts (SPEC stack); Q2 editorial defaults (accepted, optional JSON keys); Q3 per-type policy (accepted, H36a/b, now with the precedence of N5).

Open (does not block waves 1–2):
- **Q4 react-is bump (only if the wave-3 suite fails; Scope trigger "new dependency").** Recharts 3.11.3 accepts `react-is ^16–^19`; the installed 17.0.2 satisfies it. Recommended: keep 17; decide only on a failing run.
- **Reference price (H42)** is a [CGP] hypothesis with a default (median dossier RSU price); the CGP sets it in the UI. No decision needed now.

## 14. Probes (quoted from the review; reproduced by §4.4, not re-run here)

| Probe | Value | Used by |
|---|---|---|
| Realized 100 000 + base 300 000, room ignoring the prior | capConsumed 200 000, overCap 100 000, total 137 219.85 | §4.1, RW-14 |
| Vest 200, sold 220.5, 600 sh | acquisition gain 120 000 (not 132 300) | §3.3, RW-6 |
| RW-2 2026 FIFO vs low-acquisition-first | tax 118 119.85 vs 187 519.85; same capConsumed 300 000 | §4.3, RW-2 |
| Accumulating projected sales into `soldShares` | simulatePlan throws; budget and vest gain corrupted | §3.4, RW-18 |
| RW-1 totalTaxHorizon, row set 2026–2028 | 148 654.38 (2028 N+1 row −1 020.00), pendingCsgCarry 0 | §9.4, RW-1 |
| Span, grants to 2035, year-after sale | end 2037 (excluded by N4); vest-date sale variant end 2036 | §3.3, §9.5, RW-21 |
| D19 wait with exception (what-if) | 2026 sale 201 419,85; 2029 sale 171 236,53 | §3.7, RW-20 |
| H36a zero-discount ESPP | salary 57 336,53; PFU route 31 400,00 | §3.7, RW-20 |

## 15. Review closure (attempt 1.4)

- N1 two lot objects (engine copy with original soldShares; ledger for display): §0 R3, §2.1, §3.1 (`EngineLot`, `LedgerEntry`), §3.4, RW-17 (ledger), RW-18 (engine copy untouched, probe quoted).
- N2 D19 display source decided: `YearTaxResult` cession fields plus the re-derivation over exported helpers, pinned by RW-19; per-year only, the per-tranche claim dropped: §0 R7, §2.1, §3.1 (`D19YearDisplay`), §3.7, RW-19.
- N3 row set = horizon ∩ engine span; N+1 year a row only inside the horizon; totalTaxHorizon over computed rows of that set; RW-1 re-pinned at 148 654,38 with pendingCsgCarry 0; R-f reworded (the excluded item is the N+1 deduction year outside the horizon, RW-25): §0 R8, §3.4, §9.4, R-f.
- N4 refresh sale window (grants start+1 … start+horizon−2, sold the year after vest, inside the horizon); span end 2036 for the window, 2037 excluded; RW-21, RW-24: §0 R9, §3.3, §9.5, §14.
- N5 precedence decided: per-type policy wins under B1/B2; the wait is qualified-RSU only; RW-23: §0 R10, §3.5, §8.4 (H36a/b).
- N6 orphan numbers replaced by RW-2 (118 119,85 vs 187 519,85, same capConsumed); harness described (throwaway script, inputs, how to re-run): §4.3, §4.4, §9.0, RW-2.
- N7 ordering and date interaction stated (engine orders by saleDate, knob within a date); oracle with two distinct availableFromDates: §0 R6, §4.3, §5, the N7 oracle.
- N8 the runway surfaces the scheduled lots' own hypotheses (`domain.ts:61`), fiscal named, wave-3 requirement: §7.5, RW-UI (§9.6).
- N9 `lossRiskAbsent` provenance: set at import (`assemble.ts:202`), toggled in `OptionalFields.tsx:31-32`, persisted by `completion.ts:23,29`, read-only after commit (LotForm removed): §2.1, §3.7.
- N10 validationError classes: FATAL (every string; the engine would throw) vs FLAGGED (annualGrossIncome = 0, non-simulated lots, hypotheses); RW-26: §0 R12, §7.2, §9.6.
- N11 DS §2.5 value labels included; the « Plafond » label read from `rules.legalThreshold`; the non-simulated line carries the convert.ts reasons (`convert.ts:16-23`): §7.2, §7.3.
- N12 H31 states the unit: `expectedStockGrowthPct` is a FRACTION (`ContextForm.tsx:120` divides by 100): §2.1, §3.2, §8.4 (H31).
- N13 one line: a present JSON key wins; the built-in copy is a fallback, not a D15 constant: §0 (R16), §8.3, §11.
