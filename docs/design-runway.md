# Runway — sale-advice module (Module 2), rev 3.3

Status: design contract, rev 3.3 (closure amendments of 2026-12-01, §17: the design AS IMPLEMENTED in waves 1-3, W3b and the mapper wave). Rev 3.2 (attempt 1.5: the user's REAL refresh cadence, per-tranche wait anchor, the user's fiscal profile, the sellable default; see §16). Rev 3.1 (attempt 1.4) is closed in §15. No code written. Date: 2026-11-30.
Scope (files this design touches, all NEW unless noted): `src/runway/` (pure: `types.ts`, `schedule.ts`, `ledger.ts`, `refresh.ts`, `d19.ts`, `project.ts`, `compare.ts`, `advice.ts`, each with `.md` + `.test.ts`), `src/components/Runway.tsx` (+ `.md`, `.test.tsx`), `src/components/runway/*` (incl. `OvershootChart.tsx`, `D19Channel.tsx`), `src/App.tsx` (Runway tab wiring, ~10 lines), `src/config/tax-rules-2026.json` + `src/types/rules.ts` + `src/config/parseTaxRules.ts` (one OPTIONAL `runwayDefaults` block with a `refreshCadence` object, §8.3), `package.json` + lockfile (wave 3 only: `recharts` pinned). Cross-module change (NOT in this design's waves, §12): the sellable default of the import completion, `src/io/assemble.ts` `sellableOf` and `src/io/hypotheses.ts`, specified in `design-import-completion-ux.md` §13. The ENGINE is NOT edited (zero diff under `src/engine/`).
Contract: SPEC.md Module 2 (:28-30, :289-291), D3 (:97-102), D8 (:117-120), D9 (:121-123), D10, D15 (:161-171), D16, D19 (:176-186), stack (:56, :240); TODO.md:15, :63; INPROGRESS.md:11-14; DESIGN_SYSTEM.md §2.5 (:66-72).
Data rule: this document cites no client row, lot value or identifier. The cadence and the restriction are described as STRUCTURE and COUNTS (probe), never as dossier values. Oracles in §9 are hand-computed or script-computed fixtures (placeholder scale), not dossier values.
Verification status of this revision:
- Data facts of §2.1 were re-probed in attempt 1.5 (counts and day differences only, read-only, on the local git-ignored exports).
- Code citations re-read in attempt 1.5 (§2.2).
- Engine values (probes of the review, §14) are reused, NOT re-executed here; wave 2 re-runs them.
- Refresh oracles (§9.2) were computed by a script in attempt 1.5 (the tranche schedule, the sellable date, the leap-year effect, the window profile); they are NOT yet executed through `simulatePlan`.

## 0. Decisions at a glance

| # | Question | Decision (one line) |
|---|---|---|
| R1 | Nature | Read-only ADVICE; writes nothing into the dossier; blocks nothing (§1, §7.4). |
| R2 | Tax math | ZERO new tax math. Tax from `simulatePlan` and from the EXPORTED cession helpers (§3.7). |
| R3 | Two lot objects (rev 3.1 N1) | ENGINE copy (original `soldShares`, never mutated) is the only lot given to `simulatePlan`; LEDGER is display-only (§3.4). |
| R4 | Saleable universe (rev 3.1 B1) | Held = `shares − soldShares` of the ENGINE copy (D16); `portfolio.sales` never replayed (§3.4). |
| R5 | Cap room (rev 3.1 B2) | `room_y = max(0, target − priorRealizedQualifiedGain(y))` (§4.1). |
| R6 | Ordering (rev 3.1 N6, N7) | The engine allocates in SALE-DATE order; the D8 knob orders lots that SHARE a sale date (§5). |
| R7 | D19 display (rev 3.1 N2) | Per YEAR; `budgetUsed` and `exceptionTranches` re-derived with the exported helpers and pinned to the engine's cession totals (§3.7). |
| R8 | Row set (rev 3.1 N3) | Rows = horizon ∩ engine span; the N+1 row only inside the horizon; totals over computed rows (§3.4). |
| R9 | Refresh grants and window (rev 3.2, replaces rev 3.1 N4) | One annual grant per year, for grant years start+1 … start+horizon−6, so that the LAST tranche of the last modelled grant is sellable inside the horizon (§3.3). Grants after that are not modelled and the UI says so. |
| R10 | Precedence of per-type policies (rev 3.1 N5) | ESPP (H36a) and non-qualified RSU (H36b) are sold whole in their first sellable year under EVERY strategy; the wait is qualified-RSU only (§3.5). |
| R11 | Engine span beyond (rev 3 B5) | Years inside the span computed; years after it inside the horizon are stock-only, tax « — » (§3.4). |
| R12 | Validation classes (rev 3.1 N10) | Every `validationError` string is FATAL; flagged only: `annualGrossIncome = 0`, non-simulated lots, default hypotheses (§7.2). |
| R13 | Refresh structure (rev 3.2, replaces rev 3.1 vests-per-year) | The refresh FOLLOWS THE USER'S PLAN: one grant per year; cliff at 12 months = 25 % of the grant; then 12 quarterly tranches of 6.25 % each (the last at 48 months); each tranche sellable 365 days after its vest. Data-backed (§2.1), JSON-editable (§8.3). |
| R14 | Wait anchor (rev 3.2, R17) | The wait is anchored PER TRANCHE: a qualified tranche may be sold from its own sellable date + waitYears, not from an absolute date. |
| R15 | User fiscal profile (rev 3.2, R18) | Target case: `lossRiskAbsent = false` (the importer default) on the user's dossier. The D19 exception is then INACTIVE and the thesis holds on the cap dimension. The exception analysis stays for flag-set variants (§3.7). |
| R16 | Sellable default (rev 3.2, R19) | RSU tranches with no recorded sellable date: vest + 365 days (the plan's restriction, verified on the user's exports). ESPP: purchase date (no restriction recorded). Specified in the import design, §13 (§3.8). |
| R17 | Reference price (rev 3.1 B3) | ONE CGP input H42 (median default). The vest price of a tranche = reference × growth path to its vest year (§3.3). |
| R18 | Chart (rev 3.1) | Recharts 3.11.3 pinned; DS §2.5 labels; the legal line label read from `rules.legalThreshold`; the target line ink dashed. |
| R19 | Scope (rev 3.1 R15) | ONE calendar per session; the A/B1/B2 strip is its metrics, not Module 4. D10 ESPP recurring plan: OUT. |
| R20 | Editorial defaults (rev 3.2) | Horizon 10, wait 3 (per tranche), refresh cadence = the plan (H33, H41). The Q2 vest dates (15 June / 15 March + 15 September) are REPLACED by the plan cadence. |

**Naming note (B6, §17).** The ids `D1`, `D2`, `D3` used in review notes and in this document's amendment notes are REVIEW ids (the W1 review round), not SPEC ids. SPEC ids are written with the file reference (`SPEC.md:97-102` = D3). A naming clarification only; nothing is renamed.

## 1. Goal

Given a loaded dossier, a valid ClientContext and the CGP's refresh inputs (one annual grant value, one reference price), the Runway tab shows, in one screen, for each lot and each refresh tranche which fraction is sold in which year under the chosen ordering and target cap, and for each strategy the year-by-year engine result — cap channel (acquisition gain, cap consumed, overshoot) and D19 channel (salary part, PFU part, budget used, exception count) — with every assumption visible.

Verifiable form:
(a) on the RW fixtures of §9, the schedule and the engine totals match the oracles to 0.005 EUR (or the exact shares);
(b) on any input, the regular strategy A has `overCapGross = 0` in every computed row PROVIDED the room of §4.1 is used;
(c) the Runway tab never calls a mutator of `usePortfolio` (RW-11); the ENGINE copy's `soldShares` equals the dossier's at every point (RW-18);
(d) the rendered summary contains no recommendation verb (RW-12);
(e) no tax figure is shown for a row the engine did not compute (R11);
(f) the refresh calendar for the user's plan reproduces the data structure of §2.1 (RW-27) and the window of §3.3 (RW-31).

## 2. Current state (grounded)

### 2.1 Data facts (verified in attempt 1.5, counts and day differences only)

- **Vesting per grant.** Six grants in the BenefitHistory export, thirteen tranches each. The first vest falls 372 to 379 days after the grant date for four grants and 406 days for two (the probe's outliers). The gaps between consecutive tranches are 90 to 92 days (quarterly). 32 distinct vest dates across the six grants (staggered grants). The user's arithmetic: cliff = 1/4 of the grant, then 12 × 1/16 (quarterly).
- **Sellable restriction.** On the Blocked sheets of both holding snapshots, First Sellable Date = Vest Date + 365 days on 29 of 29 populated tranches (15 + 14); Transferable Date = First Sellable Date on the same 29 rows. The remaining tranches have BLANK sellable columns (10 + 17): an export threshold on vest recency, not a different rule.
- **ESPP.** First Sellable and Transferable read "NA" (no recorded restriction) (probe). Purchases are semi-annual (user report).
- **Observed sales (user report, not re-probed).** RSU sales occur 18 to 48 months after vest, that is at least six months after the restriction. ESPP sales occur from the purchase day to about 21 months after it.
- **The 365-day literal.** The restriction is 365 DAYS, not one calendar year: a vest of 2031-06-15 is sellable on 2032-06-14 (2032 is a leap year). Oracles use the literal.

### 2.2 Facts (code, re-read in attempt 1.5)

- Tab placeholder `src/App.tsx:14` (`TABS`), `App.tsx:95-104`; store reads `src/hooks/usePortfolio.ts:10-30`; `LotCommon` fields `financialPerformance`, `performanceBudgetConsumed`, `lossRiskAbsent`, `hypotheses` (`src/types/domain.ts:61`).
- Engine: `simulatePlan` (`src/engine/simulate.ts:78`), its span `horizonOf` (`simulate.ts:34-42`); `routeCessions` EXPORTED (`src/engine/cession.ts:76`); helpers `holdingExceeds` (`cession.ts:21`), `performanceBudgetLeft` (`cession.ts:32`), `cessionRegimeOf` (`cession.ts:39`); the exception `lot.lossRiskAbsent === true && holdingExceeds(lot.availableFromDate, sale.saleDate, riskLossHoldingYears)` (`cession.ts:52-53`), measured from the SELLABLE date per sale.
- Engine's reads of `soldShares`: `validate.ts:118-122` (cap), `cession.ts:33` (budget remaining share), `year.ts:59` (non-qualified vest gain). Sale order: `year.ts:27-28` and `cession.ts:77` sort by saleDate.
- `capRemainingFor` (`src/engine/gains.ts:6`): room = legal threshold − realized qualified gain of the year; `rsuBasisPerShare` (`gains.ts:15-17`); `capitalGainOnSale` (`gains.ts:48-56`); `nonQualifiedVestGain` (`gains.ts:37-38`).
- `validationError` (`src/engine/portfolio.ts:66`): lots, context, horizon only (`sales: []`).
- `lossRiskAbsent` provenance: the importer writes `false` (`src/io/assemble.ts:202`); the completion toggle `OptionalFields.tsx:31-32`; persisted `completion.ts:23,29`; read-only afterwards.
- Sellable default TODAY: `sellableOf` (`src/io/assemble.ts:126-132`) falls back to the ACQUISITION date with the blackout notice (`src/io/hypotheses.ts:14`, `NOTICE.sellable`). Changed by §3.8 (import design §13).
- `annualGrossIncome` default `0` (`src/data/defaults.ts:12`). `expectedStockGrowthPct` stored as a FRACTION (`src/components/ContextForm.tsx:120`).
- FX: `toReportedLot` (`src/fx/convert.ts:68`); the Diagnostic's `views` (`src/components/Diagnostic.tsx:69`), `reported` (`:72`), `countOf` (`:73`), `convertedForeign` (`:74`), `notConverted` (`:75`); reason strings `src/fx/convert.ts:16-23`.
- Stack: `react` ^19.3.1 (`package.json:15`); `react-is` 17.0.2 installed; `package-lock.json:2878`.

### 2.3 Recorded facts (constats) and resolution

- **C1 Recharts absent from the code**; required by SPEC (`SPEC.md:56`, `:240`, `TODO.md:15`). Resolution: wave 3, pinned (R18).
- **C2 `lotOrdering` not implemented.** Resolution: `schedule.ts` (wave 1), `RunwayParams.ordering` (session), not a scenario config (§11).
- **C3 Rules parser is strict** (`src/config/parseTaxRules.ts:167`, `src/config/fields.ts:35`). Resolution: the optional `runwayDefaults` block with its `refreshCadence` object, parser block and test in wave 1 (§8.3).
- **C4 (rev 3.2) The refresh was modelled as one value per year with vest dates 15 June and 15 March + 15 September.** The data show a different structure (§2.1). Resolution: the refresh follows the plan (R13), the old vest dates are removed from the defaults.
- **C5 (rev 3.2) The wait was anchored to an absolute year.** The plan's restriction is per tranche. Resolution: per-tranche anchor (R14).
- **C6 (rev 3.2) The assembler's sellable default is the acquisition date with a blackout notice.** The data show a uniform 365-day restriction on the RSU tranches. Resolution: RSU default = vest + 365 days (R16), in the import design §13.

## 3. Contract

### 3.1 Types (`src/runway/types.ts`, pure)

```ts
export type Ordering = "fifo" | "lowAcquisitionFirst";            // D8: orders lots that share a sale date (R6)
export type Strategy = "regular" | "waitLiquidateAll" | "waitThenCapped";

export interface RefreshInput {
  annualGrantValueEur: number;           // EUR of VEST value of the ONE annual grant (H32). Ordre de grandeur. 0 = none.
  referencePricePerShare: number;        // H42: today's (session-date) reference price, base of the price path (CGP input); vest prices follow §3.3
}
// The cadence is NOT a UI input: it is the plan's structure, read from the JSON (RefreshCadence, §8.3).

export interface RunwayParams {
  targetAnnualAcquisitionGain: number;   // D3 planning cap: 0 < target <= rules.legalThreshold; default = legalThreshold
  ordering: Ordering;
  refresh: RefreshInput;
  horizonYears: number;                  // integer 1..15 (H41)
  waitYears: number;                     // integer 0..horizonYears-1; anchored PER TRANCHE (R14, §3.5)
  sessionDayIso: string;                 // App's fx.todayIso (single clock)
}

export interface EngineLot {             // two objects per lot (rev 3.1 N1); the engine copy is the only lot given to simulatePlan
  lot: Lot;                              // dossier lot as stored (original soldShares), or a synthetic refresh RsuLot (one per tranche)
  origin: "dossier" | "refresh";
}
export interface LedgerEntry {           // display only; never read by the engine
  lotId: string;
  heldShares: number;                    // shares − soldShares of the ENGINE copy at the start
  soldProjected: Record<number, number>; // year → shares the schedule sells in that year
  remainingAtEnd: number;
}

export interface SaleTranche {
  lotId: string;
  label: string;
  year: number;
  saleDate: string;                      // ISO
  shares: number;                        // rounded DOWN to 1e-6 (dossier) or integer (refresh, H39)
  fractionOfHeld: number;
  reason: "cap" | "sellable" | "waiting" | "perTypePolicy" | "refreshWindow";
}

export interface D19YearDisplay {        // per YEAR (rev 3.1 N2)
  salaryGain: number;                    // = engine cessionSalaryGain (after loss netting), RW-19
  pfuGain: number;                       // = engine cessionPfuGain, RW-19
  budgetUsed: number;                    // re-derived with the exported helpers (§3.7)
  exceptionTranches: number;             // count of the year's sales on which the lot-level exception applies
  basis: "acquisition" | "h20";          // the D19 base used (H20)
  lossRiskAbsent: "false-import" | "true-saisi" | "true-manual";   // the value and its origin (§3.7)
}

export interface StrategyYear {
  year: number;
  row: "computed" | "stockOnly";
  acquisitionGain: number | null;        // YearTaxResult.acquisitionGain
  capConsumed: number | null;
  overshoot: number | null;              // acquisitionGain − capConsumed (R6)
  d19: D19YearDisplay | null;
  blockedStock: number;                  // EUR: sellable qualified shares still held at year end × price path (no tax)
  heldQualifiedEnd: number;              // shares held at year end (LEDGER)
  householdTaxableBase: number | null;
  tmi: number | null;
  totalTax: number | null;
  frozenAssumption: boolean;             // D9
  tranches: SaleTranche[];
}

export interface StrategyResult {
  strategy: Strategy;
  engineSpan: { start: number; end: number };
  rowSet: { from: number; to: number };  // horizon ∩ engine span (R8)
  years: StrategyYear[];
  modelledGrants: number[];              // refresh grant years inside the window (R9, §3.3)
  unmodelledGrantsFrom: number | null;   // first refresh grant year outside the window, if any (UI line)
  computedYears: number;
  blockedYears: number;
  overshootYears: number;
  maxTmi: number | null;
  totalTaxHorizon: number;               // sum of totalTax over COMPUTED rows of rowSet (R8)
  residualHeldAtEnd: number;             // shares held after the last horizon year (incl. unsold refresh shares)
  pendingCsgCarry: number;               // the N+1 deduction not realised inside rowSet (R-f)
  ledger: LedgerEntry[];
}
```

**Implemented display fields (B1, review N1).** `StrategyYear` also carries `ir`, `ps`, `activityLevies`, `cehr` and `netProceeds` (`number | null`, null on stock-only rows), mapped from `YearTaxResult`. They are the per-row detail of §7.2 item 8; they are not in the block above at design time.

### 3.2 Pure functions (signatures)

```ts
// schedule.ts
export function targetRoomFor(target: number, priorRealizedQualifiedGain: number): number;   // max(0, target − prior)
export function buildSchedule(lots: readonly EngineLot[], params, rules, ctx, strategy): StrategyCalendar;   // implemented: { tranches, ledger }
// Greedy per year; candidate order (saleDate, ordering key, id) (§5). Qualified RSU: shares = roundDown(min(LEDGER held, room / base), 1e-6).
// Per-type lots (H36a, H36b): sold WHOLE in their first sellable year under every strategy (R10).
// Anchor of a qualified tranche (R14): its own sellable date (dossier availableFromDate; refresh: vest + 365 days) + waitYears.
// Regular strategy: anchor = sellable date (no wait). B1 and B2 use the anchor (§3.5).

// ledger.ts (display only)
export function openLedger(lots: readonly EngineLot[]): LedgerEntry[];
export function recordSale(ledger: LedgerEntry[], lotId: string, year: number, shares: number): LedgerEntry[];   // implemented: array in, new array out; the input is not mutated

// refresh.ts (rev 3.2, §3.3)
export function refreshTranches(grantYear: number, input: RefreshInput, cadence: RefreshCadence, params, ctx): EngineLot[];   // 13 tranches for one grant (implemented: ctx, not rules; zero-share tranches included, dropped by refreshLots)
export function refreshLots(input: RefreshInput, cadence: RefreshCadence, params, ctx): RefreshPlan;   // implemented: ctx, not rules; adds grantsRoundedToZero (RW-7)

// d19.ts (rev 3.1 N2)
export function d19YearDisplay(input: SimulationInput, year: number, resolve: RulesResolver): D19YearDisplay;

// project.ts
export function projectStrategy(lots, params, rules, ctx, strategy, resolveRules, cadence): StrategyResult | RunwayError;
// 1. validationError on the EUR views (R12, FATAL). 2. schedule on the LEDGER. 3. simulatePlan on ENGINE copies with the tranches as sales.
// 4. rowSet = horizon ∩ engine span; rows read YearTaxResult and d19YearDisplay. NEVER calls computeYear.
export function compareStrategies(...): (StrategyResult | RunwayError)[];
export function adviceOf(results, lots): AdviceSummary;
```

**Implemented signature deviation (B2, wave 2 D4).** The refresh input is not a standalone argument: it is passed as the `params.refresh` sub-object (`RunwayParams.refresh`, `src/runway/types.ts`). `refreshLots(cadence, params, ctx)` (`src/runway/refresh.ts:79`) reads `params.refresh.annualGrantValueEur` and `params.refresh.referencePricePerShare`. The signatures above show the design's shape; the code is authoritative.

Price path (H31): `price_y = base × (1 + g)^(y − sessionYear)`, `g` a FRACTION (0.05 = 5 %, from `expectedStockGrowthPct`). `base` = `currentPricePerShare` for dossier lots; H42 (the session-date reference) for refresh tranches.

### 3.3 Refresh: the plan's structure, the window, the basis (R9, R13, R17)

**Structure (one annual grant of value A, grant date G = `${y}-06-15`, convention H33g, CGP-editable):**
- Tranche 0, the cliff: vest at G + 12 months, value 0.25 × A.
- Tranches 1 to 12, quarterly: vest at cliff + 3k months (k = 1 … 12), value 0.0625 × A each. The last vest is at G + 48 months.
- Sellable date of every tranche: vest + 365 days (H44). First sellable: the cliff's, at G + 24 months. Last sellable: the last vest + 365 days.
- Shares per tranche = `floor(value / vest price of its vest year)` (H39). Rounding is per tranche, so a small grant can round to zero shares: a grant whose total shares are 0 is flagged « renouvellement arrondi à 0 action », never silent (RW-7).
- The vest price of a tranche = `referencePricePerShare × (1 + g)^(vestYear − sessionYear)` (H42, H31; §3.3 formula, reading adopted in attempt 4.3).

**Basis, cap and D19 (unchanged in substance from rev 3.1):** the qualified basis at sale = `min(vest, sale)` (`gains.ts:17`); on a rising path the acquisition gain is `shares × vest`. The cap is consumed at SALE (`capRemainingFor`, `gains.ts:6`), so the tranche's acquisition gain lands in its sale year, not its vest year. Each sale has a capital gain `(sale − vest) × shares` routed through D19. Synthetic refresh lots have `lossRiskAbsent = false` (the exception is inactive for them, §3.7).

**Window (R9, replaces rev 3.1's year-after rule).** Grant years modelled: `start+1 … start+horizon−6`. The last tranche of the last modelled grant is then sellable by `start+horizon−1` (the last horizon year): for start 2026 and horizon 10, grants 2027 to 2030, last sellable 2035-06-15 (grant 2030). Grant 2031 would have its last sellable on 2036-06-14, outside the horizon: it is NOT modelled, and the UI line states « renouvellements à partir de {y} non modélisés (sortie de l'horizon) ». Grants that are modelled but whose shares are not sold in the horizon (B1 or B2 waits) are residual (`residualHeldAtEnd`).

**Reference (H42).** ONE CGP input, the reference price at the session date (today's price), not a vest price. Vest prices follow the price path from it (see the formula above). Default: the median `currentPricePerShare` over the dossier's RSU lots, flagged « prix de référence du renouvellement : valeur comptable médiane, modifiable ».

**Refresh lots** are qualified RSU (H30), one engine lot per tranche, NOT persisted, never shown as dossier lots (tag « renouvellement (ordre de grandeur) »).

**What the typed input is.** The annual grant VALUE A (vest value), not the yearly gain profile: the calendar shows the actual sale-year gains (§9.2, RW-21: the acquisition gain of the four grants of the window is 475 200 over 2029–2035, with the profile in RW-21).

### 3.4 Projection: copies, ledger, row set, span, validation

- **Two lot objects (rev 3.1 N1).** The ENGINE copy of each dossier lot is the stored lot unchanged (original `soldShares`). The LEDGER tracks projected sales for the schedule and the display.
- **Why not one object.** Writing projected sales into the engine copy's `soldShares` makes `validate.ts:118-122` count them twice and changes `cession.ts:33` and `year.ts:59` (probe, review: `simulatePlan` throws and the budget and vest gain are corrupted). RW-18.
- **Held shares (R4).** `portfolio.sales` are never replayed (their tax is already in `soldShares`, `realizedGains`, `performanceBudgetConsumed`). RW-15.
- **Schedule never exceeds held (RW-16).** Per lot, `Σ tranches.shares ≤ heldShares + 1e-6`.
- **Row set (R8).** `span = [start, end]` from `horizonOf` (`simulate.ts:34-42`), `horizonEnd = start + horizonYears − 1`; `rowSet = [start, min(horizonEnd, span.end)]`. A row after `span.end` but inside the horizon is `stockOnly` (it can exist only when `span.end < horizonEnd`). The N+1 year `span.end` is a row only inside the horizon. `totalTaxHorizon` sums computed rows of `rowSet`. `pendingCsgCarry` is the N+1 deduction not realised inside `rowSet` (zero when that row is inside it; R-f).
- **Degenerate span (B7, review N3).** An empty plan gives a degenerate engine span (`project.ts:176`). The row set `[start, min(horizonEnd, span.end)]` then reduces to the empty set: no computed row, totals are zero, and the UI shows the empty state (not an error).
- **Validation (R12).** `validationError` on the EUR views first (FATAL classes, §7.2). Sale-level errors come from `simulatePlan` and become a `RunwayError`.
- **Frozen rules (D9).** `rulesForYear`; `frozenAssumption` per row.

### 3.5 Strategies, per-tranche anchor and precedence (R10, R14)

- **Anchor.** A qualified tranche (dossier or refresh) has anchor = its sellable date + `waitYears` for B1 and B2; anchor = sellable date for the regular strategy. The wait is per tranche (C5): a late-vesting tranche has a late anchor.
- **A « vente régulière dès l'année 1 »:** every qualified tranche sells from its sellable date under the capped greedy (room §4.1); per-type lots sell in their first sellable year.
- **B1 « attente puis liquidation »:** each qualified tranche is sold at its anchor with the room IGNORED (H40). Overshoot appears in the years where several anchors cluster. Cap channel: the overshoot of those years (stock − room).
- **B2 « attente puis rythme plafonné »:** each qualified tranche waits to its anchor, then the capped greedy applies from the anchor. Blocking appears when anchors are later than the room allows.
- **Precedence (R10, decided rev 3.1):** per-type lots (H36a ESPP, H36b non-qualified RSU) are sold whole in their first sellable year under EVERY strategy. The wait is a qualified-RSU device. Oracle RW-23 (B1 with an ESPP lot).
- **Fixtures.** The RW fixtures of §9.1 have sellable date 2026-01-01, so their anchor under B1 and B2 is 2029-01-01 with waitYears 3: the rev-3.1 values of RW-4 and RW-5 are UNCHANGED by the anchor change. Only the refresh and the mixed-tranche cases change (RW-28).
- Attribution: the over-cap fraction is taxed by the CAP regime (salary base 10 % deduction plus activity levies, RW-10), not by D19 (§3.7).

### 3.6 Metrics (R6)

- overshoot_y = `acquisitionGain − capConsumed` (`YearTaxResult`, `api.ts:110`). Derived.
- blockedStock_y = Σ over sellable qualified tranches of `heldQualifiedEnd_y × price_y`. Stock metric.
- blockedYears, overshootYears, maxTmi, totalTaxHorizon, residualHeldAtEnd, pendingCsgCarry: reads or sums over `rowSet`.

### 3.7 D19 display per year and the thesis (R7, R14, R15)

- **Source.** The engine's per-year D19 totals are `cessionSalaryGain` and `cessionPfuGain` of `YearTaxResult` (`src/types/api.ts:131-132`), after loss netting.
- **Budget and exception.** `routeCessions` does not return `budgetUsed` or the exception count. `d19YearDisplay` re-derives them with the EXPORTED helpers on the same input, in saleDate order (as `routeCessions`, `cession.ts:77`): `gain = capitalGainOnSale(...)`, `budgetLeft = performanceBudgetLeft(lot, consumedSoFar, rules)`, `split = cessionRegimeOf(lot, sale, gain, budgetLeft, rules)`; `budgetUsed` = Σ `split.budgetUsed`; `exceptionTranches` = count of the year's sales with `lot.lossRiskAbsent === true && holdingExceeds(lot.availableFromDate, sale.saleDate, riskLossHoldingYears)`. No new tax math; the 12-line loop mirrors `routeCessions`.
- **Agreement (RW-19).** The re-derived salary and PFU sums, after `netCessionLoss` (as `simulate.ts:82`), equal the engine's per-year totals within 0.005.
- **Per YEAR (rev 3.1 N2).** The exception is a count of the year's sales, not a per-tranche claim.
- **The exception with the real cadence (rev 3.2).** `holdingExceeds(sellable, sale, 2)` is true when the sale is more than two years after the sellable date. For an RSU tranche, sellable = vest + 1 year, so the exception needs a sale after vest + 3 years, per tranche. Under the wait (sale at sellable + 3 years = vest + 4 years) every sale would cross the line, but only for a lot with `lossRiskAbsent = true`. The regular strategy (sale at sellable) never crosses it.
- **Target case (R15, the user's profile).** `lossRiskAbsent = false` on the user's imported lots (`assemble.ts:202`, not toggled). The exception is inactive for every tranche: the wait does NOT flip any gain to PFU. The thesis (wait vs regular on the cap dimension) therefore holds FULLY on the target dossier; the D19 display shows `exceptionTranches = 0` for every year and the salary/PFU split as computed. RW-29.
- **Flag-set variants (what-if).** `lossRiskAbsent = true` changes the picture: probe (review): the 2026 sale 201 419,85 and the 2029 sale 171 236,53 (the whole gain PFU in 2029); H36a zero-discount ESPP: salary route 57 336,53 vs PFU route 31 400,00. These stay as displayed variants, not the default. RW-20.
- **lossRiskAbsent provenance (rev 3.1 N9).** The value and its origin: `false-import` (the importer's default), `true-saisi` (set in the completion toggle, `OptionalFields.tsx:31-32`, persisted `completion.ts:23,29`), `true-manual` (a manual lot, if the CGP creates one). Shown on each year's D19 line.
- **H20.** `basis = h20` when `financialPerformance` is null (engine default = acquisition gain); the budget is `multiple × acquisition gain` (H29). For most RSU the salary channel is small.

### 3.8 Sellable default (R16, specified in the import design)

- RSU dossier tranches with no recorded sellable date: `availableFromDate = vest + 365 days` (H44), kind `hypothese`, not fiscal, with the notice « restriction de 12 mois du plan, observée sur vos exports — modifiable ». The runway consumes the assembler's value; it does not compute it.
- ESPP: the purchase date (no restriction recorded), notice « aucune restriction enregistrée dans vos exports — fenêtres de vente non connues ».
- The runway's own refresh tranches use the same rule (vest + 365 days), so the two are consistent.
- Where it lands: `design-import-completion-ux.md` §13 (`src/io/assemble.ts` `sellableOf`, `src/io/hypotheses.ts`). Not in this design's waves 1–3.

## 4. Cap room and the tax (rev 3 B2, rev 3.1 W1, N6)

### 4.1 The formula
`room_y = max(0, target − priorRealizedQualifiedGain(y))`, with `priorRealizedQualifiedGain(y)` = Σ `ClientContext.realizedGains[y].qualifiedGain` + the qualified base of the runway's own earlier sales in y. Probe (review): realized 100 000 + base 300 000 with the room ignoring the prior gives `capConsumed` 200 000, `overCap` 100 000, total 137 219,85. RW-14.

### 4.2 Invariant
Strategy A has `overCapGross = 0` in every computed row, PROVIDED the greedy uses `room_y`. RW-3, RW-14.

### 4.3 The cap split is order-invariant; the tax is not
- The engine's split is order-invariant within a year (`year.ts:27-28`, `splitAgainstCap` `gains.ts:26`): Σ withinCap = min(Σ base, room).
- The year's tax is not (D19 routing in saleDate order, `cession.ts:77-88`; bases differ by lot). Probe (review, RW-2): 2026 tax FIFO 118 119,85 vs low-acquisition-first 187 519,85 with the same base 300 000 and `capConsumed` 300 000. The UI never presents D8 as tax-neutral.
- Harness: §4.4.

### 4.4 Harness
A throwaway script under `src/runway/__harness__/` (not committed) calls `simulatePlan` on the fixtures of §9 with the placeholder scale and ORIGINAL `soldShares`. Wave 2 replaces it by the RW tests.

## 5. Ordering, date interaction, fractioning, rounding (rev 3.1 N6, N7; W5)

- Sort key: `(saleDate, ordering key, id)`; ordering key = `(availableFromDate, id)` for FIFO, `(vest price asc, availableFromDate, id)` for low-acquisition-first.
- The engine sorts by saleDate; ties keep input order (`year.ts:27-28`). The knob orders only lots sharing a sale date. Sale date = max(availableFromDate, floor) (H34) for dossier lots; for refresh tranches the sale date is the sellable date (vest + 365 days) in the regular strategy.
- Oracle (RW-2b, rev 3.1 N7): L1 vest 100, availableFromDate 2026-12-15; L2 vest 300, availableFromDate 2026-11-30. L2's sale date precedes L1's, so L2 consumes the room first under BOTH orderings. The test asserts identical tranches under FIFO and low-acquisition-first.
- Qualified dossier shares: `roundDown(min(LEDGER held, room / basePerShare), 1e-6)`. A lot with base 0 consumes no room and is sold whole.
- Refresh shares: integers, rounded DOWN per tranche (H39).

## 6. Out of scope (binding)

- Comparator D6 and rebound-rate solver (Module 3); the scenario comparator (Module 4, which REUSES `buildSchedule`, `projectStrategy`, `compareStrategies`).
- D10 ESPP recurring plan: OUT (R19). Future grants beyond the window: NOT modelled, stated in the UI (§3.3).
- PDF/print sheet (D14); Module 1 changes; the concentration chart.
- Persistence of runway parameters (session state only).
- PER, product catalogue (SPEC Out of scope); ESPP market-value tax nuances; other jurisdictions; capital-loss carry-forward (H8).
- Real-time price feeds (ANTI_PATTERNS #23).
- Modelling the user's observed sale timing (18–48 months post-vest): the module shows the RULE; it does not predict the CGP's sales (§10 R-o).

## 7. UI shape (`src/components/Runway.tsx`)

### 7.1 State and wiring
Parameters live in `App` (`App.tsx:36-40`); a tab switch does not reset them. `Runway` receives `portfolio`, the EUR views, `fx.todayIso` and the parameter state. It never calls a `Portfolio` mutator (R1, RW-11).

**NEW RULE (B4, wave W3b, user decision 2026-12-01): no strategy is preselected on the Runway tab.** With no selection: the flags, the selector (nothing checked), the three-strategy strip and ONE prompt line « Choisissez une stratégie pour afficher le calendrier détaillé. » are shown; the calendar, the chart and the per-year details are gated on the selection. The FATAL line is selection-independent: a FATAL dossier shows the error with or without a selection (the selected strategy's error, else the FIRST error among the three, `Runway.tsx`).

### 7.2 Layout and validation classes
1. Header: kicker « Module 2 », title « Calendrier de cession » (the tab keeps « Runway »), deck « Ordre et fractions de cession sous le plafond de {legalThreshold} € » (read from the rules).
2. Inputs (always visible, 4 fields): renouvellement annuel (EUR de vest, « ordre de grandeur »), prix de référence du renouvellement (H42), cible annuelle (default = legal, ≤ legal), ordre des lots (FIFO / faible gain d'acquisition d'abord, with the R6 notice). The vests-per-year input of rev 3.1 is REMOVED: the cadence is the plan's (R13).
3. Folded « Hypothèses avancées » (`<details>`, closed): horizon (H41), attente (H41, per tranche), the plan cadence (H33: grant date, cliff, quarterly, sellable days; read-only from the JSON), the sellable default of dossier lots (H44), price growth (fraction shown as %), rules year and frozen flag. Each default shows its hypothesis id and « valeur par défaut, modifiable ».
4. **FATAL classes (no projection, error line, no number):** every `validationError` string (lots, context, horizon) and any `simulatePlan` throw.
   **Partial failure (B5, orchestrator decision, review W3b r2 M2): NOT a FATAL state.** When some strategies error and others succeed, the strip shows the successful strategies only; the errored ones are silently omitted in this UI. Surfacing per-strategy errors is deferred to the sale-schedule optimizer design.
5. **FLAGGED classes (projection runs):** `annualGrossIncome = 0` → « revenu hors RSU non renseigné : TMI indicatif » next to the TMI; non-simulated lots → « {n} lot(s) non simulé(s) : {reason} » (`convert.ts:16-23`); refresh grant that rounds to 0 shares → « renouvellement arrondi à 0 action » (RW-7); grants after the window → « renouvellements à partir de {y} non modélisés (sortie de l'horizon) ».
6. Summary zone: the calendar of the selected strategy (per lot and per refresh tranche, fraction sold per year from the LEDGER), then the strip (blocked years, overshoot years, TMI max, total tax over computed rows, computed range, D19 totals per strategy).
7. Chart (Recharts, §7.3): acquisition gain per computed row, selected strategy; stock-only rows are gaps.
8. Per-row detail folded (`<details>`, closed): cap channel, D19 channel (§3.7, with the `lossRiskAbsent` origin), taxable base, TMI, IR, PS, levies, CEHR, total, net, frozen flag.

### 7.3 Chart (Recharts)
RECHARTS 3.11.3 pinned (R18), installed in wave 3 (§8.5). `OvershootChart.tsx`: one `Bar` per computed row; `ReferenceLine` at `rules.legalThreshold` in oxblood, 1.5 px, label « Plafond {legalThreshold / 1000} k€ » read from the rules; `ReferenceLine` at the target in ink, dashed (DS §2.5: oxblood is the only threshold colour). `isAnimationActive={false}`. DS §2.5 value labels: inside the bar top in paper colour when tall enough, otherwise above in ink, Newsreader `tabular-nums`; x labels Franklin 12 px uppercase; horizontal grid only, `stroke` hair, dashed `2 4`. Wrapper `div` with `role="img"` and an `aria-label` stating the values. Tests pass explicit `width`/`height`.

### 7.4 Read-only and non-advice
Read-only caption: « Simulation indicative des cessions possibles sous les paramètres saisis. Ce n'est pas une recommandation : le CGP décide. » The banner stays global (`DisclaimerBanner`). A FATAL class shows an error line and disables the projection (ANTI_PATTERNS #22).

### 7.5 Copy rules and the lots' own hypotheses
- French; amounts via `Amount`; fractions « 75 % ».
- Forbidden verbs: « il faut vendre », « je recommande », « meilleure option », a « recommandé » badge (ANTI_PATTERNS #21). Use « ordre possible », « fraction plafonnée », « stock bloqué ».
- Every figure carries its basis: rules year, frozen flag, refresh « ordre de grandeur », ordering « heuristique », and each default as a hypothesis (H33, H36a, H36b, H41, H42, H44).
- Each scheduled dossier lot shows its own `hypotheses` entries (`domain.ts:61`), fiscal ones named (N8, rev 3.1).

## 8. Code shape, reuse, configuration, hypotheses

### 8.1 Reuse ladder
| Need | Reuse (exists) | New |
|---|---|---|
| Tax of a projected year | `simulatePlan` (`simulate.ts:78`) | none |
| Engine span | `horizonOf` (`simulate.ts:34-42`) | none |
| Validation | `validateSimulationInput` inside `simulatePlan`; `validationError` (`portfolio.ts:66`) | none |
| Qualified basis and gains | `qualifiedBase` (`gains.ts:21`), `capitalGainOnSale` (`gains.ts:48-56`) | none |
| D19 per-year display | `routeCessions` (`cession.ts:76`) for sums; `holdingExceeds`, `performanceBudgetLeft`, `cessionRegimeOf` for budget and exception | `d19.ts` (the loop over exported helpers, §3.7) |
| Engine room | `capRemainingFor` (`gains.ts:6`) | none |
| Planning room | `targetRoomFor` (§4.1) | `schedule.ts` |
| TMI, frozen rules, EUR views | `marginalRate` (`household.ts:42`), `rulesForYear` (`resolveRules.ts:80`), `toReportedLot` (`convert.ts:68`) | none |
| Calendar, ledger, refresh | none | `schedule.ts`, `ledger.ts`, `refresh.ts` |
| Aggregates | none (from YearTaxResult) | `project.ts`, `compare.ts`, `advice.ts` |
| Bar chart | Recharts 3.11.3 (wave 3) | `OvershootChart.tsx` |
| UI | `Callout`, `Amount`, `DisclaimerBanner` | `Runway.tsx`, `runway/*` |

### 8.2 File tree (new)
`src/runway/types.ts`, `params.ts`, `dates.ts`, `schedule.ts`, `ledger.ts`, `refresh.ts`, `d19.ts`, `project.ts`, `compare.ts`, `advice.ts` (+ `.md`, `.test.ts`); `src/runway/__fixtures__/rwFixtures.ts` (+ `.md`); `src/components/Runway.tsx` (+ `.md`, `.test.tsx`); `src/components/runway/OvershootChart.tsx`, `YearDetail.tsx`, `CalendarTable.tsx`, `D19Channel.tsx` (+ `.md`). `package.json` and lockfile: wave 3 only.

### 8.3 `runwayDefaults` in the rules JSON (D15, rev 3.2)
OPTIONAL key:
`"runwayDefaults": { "horizonYears": 10, "waitYears": 3, "refreshCadence": { "grantMonthDay": "06-15", "cliffMonths": 12, "cliffFraction": 0.25, "quarterlyTranches": 12, "quarterlyMonths": 3, "sellableDays": 365 } }`
- The quarterly fraction is DERIVED: `(1 − cliffFraction) / quarterlyTranches` (= 0.0625). The parser checks that the fractions sum to 1 and that the months are integers.
- Precedence (rev 3.1 N13): a PRESENT key wins; an ABSENT key falls back to the built-in copy, which is not a D15 constant.
- `schemaVersion` stays 1 (D15 deviation, §11). Values are CGP-editorial (D15b), not tax law.

### 8.4 Hypotheses (JSON ids continue from H29)
- H30 Refresh tranches are qualified RSU; the cap applies at sale; no salary at vest (D1). [CGP] Pending.
- H31 Price path `base × (1 + g)^(y − start)`, `g` a FRACTION; base = `currentPricePerShare` (dossier) or H42 (refresh). [CGP] Pending.
- H31-FX The FX rate of each lot is held constant over the horizon. [convention] Convention.
- H32 Annual grant VALUE (vest value), nominal, one grant per year in the window. [CGP] Pending.
- H33 Refresh structure = the user's plan: grant at G = `${y}-06-15` (H33g, convention, CGP-editable); cliff at 12 months = 25 %; 12 quarterly tranches of 6.25 % at 3-month steps; last vest at 48 months; sellable = vest + 365 days (H44). [CGP, DATA-BACKED] ACCEPTED (rev 3.2; replaces the Q2 vest dates).
- H34 Sale date convention for dossier lots = max(availableFromDate, floor), floor = session day in the session year, else 1 January. [convention] Convention. (Refresh tranches use their sellable date.)
- H35 Years beyond the ruleset use the frozen ruleset (D9). [SPEC D9]
- H36a ESPP lots: sold whole in their first sellable year under every strategy; D19 routing unchanged. [CGP, declared D8] ACCEPTED (Q3).
- H36b Non-qualified RSU lots: as H36a. [CGP] ACCEPTED (Q3).
- H37 ClientContext constants across years. [engine]
- H38 Planning room `targetRoomFor` (§4.1); engine room `legal − prior` (H15). [engine + runway]
- H39 Refresh shares integers, rounded DOWN per tranche; dossier qualified sales rounded DOWN to 1e-6. [H]
- H40 Strategy B1 ignores the target: the pedagogical overshoot, labelled. [pedagogy]
- H41 Horizon 10 years; wait 3 years, anchored PER TRANCHE (R14). [CGP] ACCEPTED (Q2, rev 3.2 anchor).
- H42 Refresh reference price: ONE explicit CGP input at the session date (today's price); the vest price of a tranche follows the price path from it. Default = median `currentPricePerShare` of the dossier's RSU lots. [CGP] Pending.
- H43 WITHDRAWN (rev 3.2): the 1 January rule for refresh tranches is replaced by their own sellable date (H44).
- H44 RSU sellable date with no recorded date = vest + 365 days (the plan's 12-month restriction, observed on 29 of 29 populated tranches). [CGP, DATA-BACKED] Specified in the import design §13 (R16).

Status (doc-only annotation, attempt 4.3): `pending` for H30, H32, H42; ACCEPTED for H33, H36a/b, H41; DATA-BACKED for H33 and H44; convention for H31-FX, H34, H39, H40. The register `hypotheses[]` of `tax-rules-2026.json` carries every entry of this list with status `pending` (the richer statuses above are not in the register). None changes a tax rule.

### 8.5 Packages (wave 3)
`recharts@3.11.3`, exact pin. Its peer range (`react`, `react-dom`, `react-is`: `^16–^19`) includes React 19 and the installed `react-is` 17.0.2, so npm forces no change. `react-is` is touched only if the wave-3 suite fails (§13 Q4). No `manualChunks` (decision recorded).

## 9. Test strategy (hand-computed or script-computed; design-tax-engine §6 discipline)

Naming: `RW-n`. Fixtures reuse `src/engine/fixtures.ts` (CTX: single, 1 part, grossOther 60 000 → salary base 54 000; placeholder scale; `annualGrossIncome` 60 000). Tolerance 0.005. Each fixture fixes its dates: vest `2025-06-15` for dossier lots, sellable as stated, session `2026-11-30`, default horizon 10 (2026–2035), `lossRiskAbsent` false unless stated.

Scale (placeholder): IR(54 000) = 9 303.99; IR(93 800) = 22 258.52; IR(204 000) = 68 323.84; IR(294 000) = 108 823.84; IR(104 000) = 26 440.52.

**Which values change in rev 3.2 (re-derivation list for wave 2).** UNCHANGED: RW-1, RW-2, RW-3, RW-4, RW-5, RW-8, RW-9, RW-10, RW-13, RW-14, RW-15, RW-16, RW-17, RW-18, RW-19, RW-20, RW-22, RW-23, RW-25, §9.4 aggregates. RE-DERIVED (refresh-dependent or sellable-default-dependent): RW-6, RW-7, RW-18b, RW-21, RW-24. NEW: RW-27, RW-28, RW-29, RW-30, RW-31.

### 9.0 Harness
The review probes are reproduced by the §4.4 script before wave 2 turns them into expectations; the refresh oracles below are script-computed (attempt 1.5) and are checked by `simulatePlan` in wave 2.

### 9.1 Schedule, ledger, per-type, anchors (pure)
- **RW-1 FIFO, one lot, cap binds, no prior.** Qualified RSU, 2 000 sh, vest 200, sale price 200, sellable 2026-01-01, target 300 000, prior 0. 2026: room 300 000 → 1 500 sh (75 %). 2027: 500 sh, base 100 000.
- **RW-2 ordering changes the tax, not the cap split.** L1 1 000 sh vest 300; L2 1 000 sh vest 100; both sellable 2026-01-01 (sale date = session floor 2026-11-30, so the knob applies); sale price 300; target 300 000; prior 0. FIFO sells L1 1 000 sh (base 300 000). Low-acquisition-first sells L2 1 000 sh (base 100 000), then L1 with room 200 000 → 666.666666 sh. Tax 2026: FIFO 118 119.85; low-acquisition-first 187 519.85 (probe). `capConsumed` 300 000 both.
- **RW-2b D8 across dates (rev 3.1 N7).** L1 vest 100, availableFromDate 2026-12-15; L2 vest 300, availableFromDate 2026-11-30: identical tranches under FIFO and low-acquisition-first (L2 first by sale date).
- **RW-3** strategy A: `overshoot = 0` in every computed row (RW-1, RW-2 lots, prior 0).
- **RW-4 B1 (dossier lot).** RW-1 lot, waitYears 3: anchor 2026-01-01 + 3 years = 2029-01-01; 2 000 sh sold in 2029; overshoot = 400 000 − 300 000 = 100 000 in 2029. UNCHANGED by the anchor change.
- **RW-5 B2 (dossier lot).** Lot 2 000 sh vest 200 sellable 2026-01-01, waitYears 3, target 300 000, prior 0. Sales: 2029 1 500 sh, 2030 500 sh. Blocked (× 200): 2026–2028 400 000 each; 2029 100 000; 2030 0. blockedYears = 4. UNCHANGED.
- **RW-13 per-type under regular.** ESPP and non-qualified lots sellable 2026-03-01, 1 000 sh each, price 150: both sold whole in 2026; no room consumed.
- **RW-23 per-type under B1.** RW-4 lot plus an ESPP lot (sellable 2026-03-01, 1 000 sh, price 150), waitYears 3, B1: the ESPP lot is sold in 2026; the qualified lot in 2029.
- **RW-15** `shares 2 000, soldShares 500`, `portfolio.sales` 500 sh: `heldShares = 1 500`; the schedule sums to 1 500; the engine input's `sales` = the schedule's tranches only.
- **RW-16** per lot, every strategy: `Σ tranches.shares ≤ heldShares + 1e-6`; a violation reaches the UI as an error line.
- **RW-17 LEDGER (RW-5 under B2).** `soldProjected` 1 500 in 2029 and 500 in 2030; `heldQualifiedEnd` 2 000 in 2026–2028, 500 at the end of 2029, 0 at the end of 2030. Display only.
- **RW-18 ENGINE copy untouched.** RW-5: the engine copy's `soldShares` stays 0; the budget (`cession.ts:33`) and vest income (`year.ts:59`) equal a run with no projected sales in the engine input. Probe: accumulating the total into `soldShares` makes `simulatePlan` throw and changes both.
- **RW-28 per-tranche anchor (rev 3.2, R14).** A dossier lot with two tranches: T1 vest 2028-06-15, sellable 2029-06-15; T2 vest 2030-06-15, sellable 2031-06-15; waitYears 3, B2, target 300 000, prior 0. Anchors: T1 2032-06-15, T2 2034-06-15. Assert T1 sells in 2032 and T2 in 2034. The rev-3.1 absolute rule would have sold both in 2029 (the absolute wait from the session year): the test asserts the per-tranche anchor.

### 9.2 Refresh (rev 3.2; script-computed, grant year 2027, A = 120 000, reference 200, growth 0, regular strategy, room not binding)
- **RW-27 cadence shape.** 13 tranches; values 0.25 × A = 30 000 at vest 2028-06-15 (cliff), then 12 × 7 500 at 2028-09-15, 2028-12-15, 2029-03-15, 2029-06-15, 2029-09-15, 2029-12-15, 2030-03-15, 2030-06-15, 2030-09-15, 2030-12-15, 2031-03-15, 2031-06-15. Fractions sum to 1.0. Last vest = grant + 48 months.
- **RW-6 (re-derived).** Tranche shares: cliff 150 sh (30 000 / 200); each quarterly 37 sh (7 500 / 200 = 37.5, floor). Total **594 sh**; effective value **118 800** (typed 120 000; shortfall 1 200, below the per-tranche bound of 12 × 200 = 2 400). The shortfall is displayed, never hidden.
- **RW-6b acquisition gain by sale year (sellable = vest + 365 days).** Cliff sold 2029-06-15; quarterly sold 2029-09-15 and 2029-12-15 (2029), 2030-03-15 … 2030-12-15 (2030), 2031-03-15 … 2031-12-15 (2031) and 2032-03-14 and 2032-06-14 (2032; the last is 2032-06-14 because 2032 is a leap year, §2.1). Gain by year: **2029: 44 800; 2030: 29 600; 2031: 29 600; 2032: 14 800** (sum 118 800). Shares by year: 2029 224, 2030 148, 2031 148, 2032 74.
- **RW-7 (re-derived, rounding to zero).** A 1 000 EUR grant at reference 300: each tranche floors to 0 shares → the grant has 0 shares. Assert: the grant is flagged « renouvellement arrondi à 0 action » (never silent), the typed value 1 000 is shown as the shortfall.
- **RW-18b (re-derived).** A tranche vested 2028-06-15 at 200, sellable 2029-06-15 (365 days, no leap day in between), sold at 220: acquisition gain = shares × 200; D19 gain = shares × 20.
- **RW-30 refresh sellable (H44).** Every refresh tranche has `availableFromDate = vest + 365 days`; the cliff's first sellable date is grant + 24 months = 2029-06-15 for grant 2027.
- **RW-21 window profile (re-derived).** Grants 2027, 2028, 2029, 2030, each A = 120 000 (the window of §3.3). Shares 2 376; effective **475 200** (4 × 118 800). Acquisition gain by sale year (regular strategy): **2029: 44 800; 2030: 74 400; 2031: 104 000; 2032: 118 800; 2033: 74 000; 2034: 44 400; 2035: 14 800** (sum 475 200). Span: the last sale is in 2035, so the engine span end is **2036** and every row 2026–2035 is computed (no stock-only row).
- **RW-24 window (re-derived).** Grants modelled: 2027–2030. Grant 2031 is NOT modelled (its last sellable is 2036-06-14, outside the horizon end 2035); `unmodelledGrantsFrom = 2031`; the UI line is raised.

### 9.3 Projection (engine reuse, hand tax)
- **RW-8** regular, 2026, one tranche of RW-1 (1 500 sh, base 300 000, sale = vest): ir = IR(204 000) − IR(54 000) = **59 019.85**; ps = **55 800.00**; cehr = **3 300.00**; totalTax **118 119.85**; csgDeductibleCarry 2027 = **10 200.00**; TMI 45 %.
- **RW-9** regular, 2027, 500 sh (base 100 000), carry-in 10 200: taxable 93 800 → ir **12 954.53**; ps **18 600.00**; totalTax **31 554.53**; TMI 41 %.
- **RW-10** B1 overshoot year (2029): RW-4 lot, base 400 000, overCap 100 000: totalTax **181 319.85**; TMI 45 %. The over-cap part is taxed by the cap regime.
- **RW-14** prior: RW-1 lot with `realizedGains = [{year 2026, qualifiedGain 100 000}]`: room 200 000, base 200 000, `capConsumed` 200 000, `overCap` 0. Probe without the prior: overCap 100 000, total 137 219.85.
- **RW-19 agreement.** On RW-1, RW-4, the RW-2 low-acquisition fixture: re-derived salary and PFU per year after `netCessionLoss` equal the engine's per-year totals within 0.005; `budgetUsed` equals the consumed budget of the year's sales.
- **RW-20 flag-set probes (what-if, §3.7).** With `lossRiskAbsent = true`: 2026 sale 201 419,85, 2029 sale 171 236,53 (probe); H36a zero-discount ESPP: salary 57 336,53, PFU 31 400,00 (probe). Re-run in wave 2.
- **RW-29 the user's profile (rev 3.2, R15).** Lot with `lossRiskAbsent = false` under B2 (the wait sale 2029–2034): `exceptionTranches = 0` every year; the D19 line shows `false-import`; the salary/PFU split equals the engine's. With `lossRiskAbsent = true` (what-if) and the same sales: `exceptionTranches` equals the count of sales more than two years after sellable (RW-19 agreement).

### 9.4 Aggregates and the row set (rev 3.1 N3; unchanged)
- **RW-1 totalTaxHorizon (2026–2035 horizon; row set 2026–2028):** 118 119.85 + 31 554.53 + (−1 020.00, the N+1 row 2028) = **148 654.38** (probe); `pendingCsgCarry` = 0.
- **RW-25 horizon 2 years (rows 2026–2027):** totalTaxHorizon **149 674.38**; `pendingCsgCarry` = the N+1 deduction not realised (1 020.00 in magnitude).
- **RW-32 (wave 2, H42 reading, non-zero growth).** Reference 200, g = 0.05, session 2026, grant 2027, cliff tranche 30 000. Adopted reading: vest price in 2028 = 200 × 1.05² = 220.50, so 30 000 / 220.50 floors to **136** shares. Rival reading (reference = the vest price of the first refresh year): 200 × 1.05 = 210, floors to 142. Pin 136.
- maxTmi (RW-1) 45 %; overshootYears (RW-3, RW-5) 0; overshootYears (RW-4) 1 (2029); residualHeldAtEnd (RW-5) 0; blockedStock (RW-5) 400 000 / 400 000 / 400 000 / 100 000 / 0 (2026–2030).

**Pin provenance (B3, closure).** The RW-8 component figures (`ir`, `ps`, `cehr`, `netProceeds`) and the metric aggregations (§9.4) are pinned in `src/runway/project.test.ts`; they were absent from `StrategyYear` at design time, so the pins were added in wave 2 (§3.1 B1).

### 9.5 Span and the window
- **RW-22** dossier-only (RW-5, last sale 2030): span 2026–2031; rows 2032–2035 stock-only (tax null, no bar, excluded from totals).
- **RW-31 window.** Horizon 10 from 2026: `refreshLots` models grant years 2027–2030 and reports `unmodelledGrantsFrom = 2031`; with horizon 9 the window is 2027–2029 and `unmodelledGrantsFrom = 2030` (the rule `start+horizon−6`).

### 9.6 Read-only, wiring, validation and UI
- **RW-11** no `usePortfolio` mutator in `Runway.tsx` or `src/runway/**`.
- **RW-12** no forbidden verb in the summary strings.
- **RW-26** FATAL vs FLAGGED: `annualGrossIncome = −1` → the FATAL line, no projection; `= 0` → the FLAG, the projection runs.
- **UI (`Runway.test.tsx`):** empty dossier → « Aucun lot »; invalid target (> legal) → error line; `notConverted > 0` → « non simulé » with the reason; the strip shows the RW-5 / RW-4 counts; frozen flag on rows ≥ 2027; the hypothesis ids (H33, H36a/b, H41, H42, H44) visible; the refresh grant line and the unmodelled-grant line visible; `<details>` closed by default; the chart wrapper has `role="img"`; the chart test renders with explicit `width`/`height`.

### 9.7 Regression guard
Run unchanged: `src/engine/reference-t1-t7.test.ts`, `reference-t8-t13.test.ts`, `reference-t14-t16.test.ts`, `simulate.test.ts`, `portfolio.test.ts`, `validation.test.ts`, `arbitrations.test.ts`, `household.test.ts`, `src/io/assemble.test.ts` (the last one is re-pinned by the import design §13, not by this module). Zero-diff check on `src/engine/`. Waves 1–2 keep `package.json` unchanged.

## 10. Risks, blast radius, rollback

- **R-a Fiscal semantics (advice).** Mitigation: read-only caption, RW-12, no « recommandé », each figure's basis, each default and each lot's own hypotheses shown.
- **R-b Roughness of the refresh (rev 3.2).** The CADENCE is data-backed (§2.1); the roughness is the annual grant value A (a CGP estimate), the reference price H42 and the grant date convention H33g. The yearly profile of §9.2 is the consequence, not an input.
- **R-c Cap room and ordering.** §4.1 (prior), §4.3 (split invariant, tax not), §5 (knob within a sale date). RW-2, RW-3, RW-14, RW-2b.
- **R-d Frozen rules.** Years after 2026 use the 2026 rules (D9); the placeholder scale (H13) makes every TMI approximate.
- **R-e Price path.** One path for sales and vests (H31); a flat or falling price changes the D19 routing and the basis cap.
- **R-f Trailing N+1 deduction.** What is excluded from `totalTaxHorizon` is the N+1 deduction year when it falls outside the horizon (RW-25); it is reported as `pendingCsgCarry`.
- **R-g Blast radius.** New files only; the tab wiring; one OPTIONAL JSON block (`refreshCadence` included) with its type and parser; `package.json` and lockfile in wave 3; the cross-module sellable default is in the import design, not here. Zero engine diff. Rollback: revert the wave-3 commit; revert the tab wiring; the JSON block is ignored once its type is removed.
- **R-h Data.** No dossier value persisted; parameters are session state.
- **R-i Chart dependency.** Recharts adds bundle size; no `manualChunks`.
- **R-j D19 thesis (rev 3.2).** On the user's profile (`lossRiskAbsent = false`) the thesis holds on the cap dimension and no PFU flip occurs. The flag-set variants (RW-20) are displayed as what-ifs only.
- **R-k Stock beyond the engine span.** Stock-only rows; sums cover computed rows only (RW-22).
- **R-l FX.** Constant rate over the horizon (H31-FX); foreign unvested lots « non simulé ».
- **R-m Engine budget formula (noted).** `performanceBudgetLeft` uses the ENGINE copy's pre-horizon remaining share and subtracts in-horizon consumption; the runway inherits it and does not patch it.
- **R-n Rounding to zero (rev 3.2).** Per-tranche floors can zero a small grant (RW-7). Mitigation: the flag, never a silent zero; the typed value stays visible.
- **R-o Rule versus behaviour (rev 3.2).** The observed RSU sales happen 18–48 months post-vest (user report), not at the first sellable date. The regular strategy is a RULE, not a prediction of the CGP's sales; the UI says so next to the calendar.
- **R-p Window (rev 3.2).** Grants after `start+horizon−6` are not modelled (§3.3, RW-31): the horizon's refresh is complete only up to that grant year; the UI states it.

## 11. Amendments to SPEC.md and deviations (pointers; SPEC is NOT edited here)

- D8 (`SPEC.md:117-120`): `lotOrdering` in the RUNWAY PARAMETERS (session); ordering changes the calendar and the year's D19 tax, not the cap split; it orders lots that share a sale date (§5). H36a / H36b are the declared per-type policies.
- D3 (`SPEC.md:97-102`): `0 < target ≤ legalThreshold`; the planning room is `max(0, target − prior)` (§4.1); the engine's legal room is unchanged.
- D15 deviation (recorded): `runwayDefaults` is an OPTIONAL key under `schemaVersion: 1`, with a `refreshCadence` object; a present key wins; the built-in copy is a fallback (§8.3).
- D16 (held shares): the runway's held shares are `shares − soldShares` of the engine copy (R4).
- D9, D10: unchanged; D10 (ESPP recurring plan) out of scope (§6).
- Module 2 wording (`SPEC.md:28-30`, `:289-291`): « années pour tout écouler » is the B2/A pair (§3.5), the overshoot is B1, the D19 channel is per year (§3.7).
- Cross-module pointer: the RSU sellable default changes (vest + 365 days, import design §13). This supersedes the acquisition-date default of `design-import-completion-ux.md` §4 row e for RSU only.
- SPEC Constraints (`SPEC.md:56`) and stack (`SPEC.md:240`): Recharts stays, pinned (R18).

## 12. Ordered task list (waves, each green and committable)

- **Wave 1 — pure schedule, ledger, refresh, configuration (no UI, no dependency).** (1) optional `runwayDefaults` with `refreshCadence` in the JSON, its type and the strict parser block (derived quarterly fraction, sum check), parser tests for absent / present / invalid (C3, N13); (2) `src/runway/types.ts`, `ledger.ts` + RW-17, RW-18; `refresh.ts` (`refreshTranches`, `refreshLots`) + RW-27, RW-6, RW-6b, RW-7, RW-18b, RW-30, RW-21 (schedule level), RW-24, RW-31; (3) `schedule.ts` (`targetRoomFor`, `buildSchedule` with the sort key and the per-tranche anchor) + RW-1, RW-2, RW-2b, RW-4, RW-5, RW-13, RW-23, RW-15, RW-16, RW-28; (4) fixture `src/runway/__fixtures__/rwFixtures.ts` (+ `.md`) with the fixed dates of §9.
- **Wave 2 — projection, D19 display, span, metrics (no UI, no dependency).** (5) `project.ts` (validation gate, engine copies, row set, span, stock-only rows) + `d19.ts` + RW-8, RW-9, RW-10, RW-14, RW-19, RW-20, RW-21 (through `simulatePlan`), RW-22, RW-25, RW-29, §9.4 aggregates; the §4.4 script is retired by these tests; (6) `compare.ts`, `advice.ts`, RW-3, RW-26, zero-engine-diff check (§9.7).
- **Wave 3 — UI and the only dependency.** (7a) `npm install recharts@3.11.3` (exact pin); `react-is` only if the suite fails; (7) `Runway.tsx` + `runway/*` (4 inputs, folded hypotheses incl. the cadence and the sellable default, calendar from the LEDGER, strip, D19 channel with the `lossRiskAbsent` origin, Recharts chart, FATAL/FLAG lines, the refresh and window lines) + `Runway.test.tsx` (§9.6), RW-11, RW-12; (8) `App.tsx` wiring.
- **Wave 4 — close-out.** (9) status to implemented; `DESIGN_SYSTEM.md:5` updated by the owner's workflow; CHANGELOG/TODO (owner's workflow).
- **Cross-module dependency (not a runway wave).** The RSU sellable default (vest + 365 days) lands in the import design's dedicated wave (`design-import-completion-ux.md` §13). It is independent of runway waves 1–2 (the fixtures carry explicit sellable dates). It must land before runway wave 3 is used on the real dossier, otherwise the runway would show the acquisition-date default for the blank tranches.

Wave split check: waves 1 and 2 contain no dependency change and no UI. The dependency enters only in wave 3 with its consumer. The cross-module sellable change touches only the import io layer and is a separate wave; it does not change any runway wave.

## 13. Questions

Resolved: Q1 Recharts (SPEC stack). Q2 editorial defaults: horizon 10 and wait 3 ACCEPTED; the vest dates are REPLACED by the user's plan cadence (rev 3.2, H33). Q3 per-type policy ACCEPTED (H36a/b, precedence R10).

Open (do not block waves 1–2):
- **Q4 react-is bump (only if the wave-3 suite fails; Scope trigger "new dependency").** Recommended: keep 17.
- **Grant-date convention (H33g, 15 June).** The plan's refresh grant date is a convention; the CGP sets it in the JSON. No decision needed now.
- **Reference price (H42).** A [CGP] input with a median default; the CGP sets it in the UI.

No other open item blocks waves 1–2.

## 14. Probes and observations (not re-run here unless stated)

| Item | Value | Used by |
|---|---|---|
| Realized 100 000 + base 300 000, room ignoring the prior | capConsumed 200 000, overCap 100 000, total 137 219.85 (probe) | §4.1, RW-14 |
| RW-2 2026 FIFO vs low-acquisition-first | tax 118 119.85 vs 187 519.85 (probe); same capConsumed 300 000 | §4.3, RW-2 |
| Accumulating projected sales into `soldShares` | `simulatePlan` throws; budget and vest gain corrupted (probe) | §3.4, RW-18 |
| RW-1 totalTaxHorizon, rows 2026–2028 | 148 654.38 (N+1 row −1 020.00; probe), pendingCsgCarry 0 | §9.4, RW-1 |
| D19 wait with exception (what-if) | 2026 sale 201 419,85; 2029 sale 171 236,53 (probe) | §3.7, RW-20 |
| H36a zero-discount ESPP (what-if) | salary 57 336,53; PFU 31 400,00 (probe) | §3.7, RW-20 |
| Cliff of the six grants (verified 1.5) | 372–379 days (four grants), 406 days (two grants) | §2.1, H33 |
| Tranches per grant (verified 1.5) | 13; quarterly gaps 90–92 days; 32 distinct vest dates | §2.1, §3.3 |
| Sellable = vest + 365 days (verified 1.5) | 29 of 29 populated tranches; Transferable = First Sellable; blanks 10 + 17 | §2.1, H44 |
| Refresh window profile (script 1.5) | 475 200 over 2029–2035 (RW-21) | §9.2 |

## 15. Review closure (rev 3.1, attempt 1.4)

N1 (two lot objects), N2 (D19 source decided), N3 (row set and totalTaxHorizon), N4 (refresh window; SUPERSEDED in rev 3.2 by the plan's structure, §3.3), N5 (precedence decided, kept), N6 (harness described, §4.4), N7 (ordering and sale date, RW-2b), N8 (lot hypotheses shown, §7.5), N9 (lossRiskAbsent provenance, §3.7), N10 (FATAL vs FLAG, §7.2), N11 (chart labels, §7.3), N12 (fraction unit, §8.4), N13 (JSON precedence, §8.3). Each is kept except N4, which the user's real cadence replaces.

## 16. Rev 3.2 closure (attempt 1.5)

- **A1 The refresh cadence mirrors the user's plan** (one annual grant, cliff 25 % at 12 months, 12 quarterly tranches of 6.25 %, sellable vest + 365 days, first sellable at grant + 24 months): §2.1, §3.3, §8.3, H33, RW-27. The vest-date defaults of rev 3.1 are replaced; the vests-per-year input is removed (§7.2). The values that depended on H33 are listed in §9 (re-derived: RW-6, RW-7, RW-18b, RW-21, RW-24; new: RW-27, RW-28, RW-29, RW-30, RW-31).
- **A2 The wait is anchored per tranche** (anchor = sellable + waitYears), not to an absolute date; the thesis note with the real cadence (sale ≥ vest + 3 years per tranche for the exception): R14, §3.5, §3.7, RW-28. The fixtures with sellable 2026-01-01 keep their values (RW-4, RW-5).
- **A3 The user's fiscal profile** (`lossRiskAbsent = false`, importer default) is the target case: no PFU flip, thesis holds on the cap dimension; the flag-set variants stay as what-ifs: R15, §3.7, RW-29, R-j.
- **A4 Engine-side sellable dates of the real dossier** (blank columns of the older tranches): supplied by the assembler's sellable default (vest + 365 days for RSU), specified in the import design §13 and cross-referenced in §3.8 and §12. The runway consumes it; it does not compute it.
- Observations recorded: sales 18–48 months post-vest (user report), R-o; the refresh window ends at grant year start+horizon−6, R-p.
- Probes of the review (§14) are not re-run; the refresh oracles were script-computed in attempt 1.5 and are checked through `simulatePlan` in wave 2.

## 17. Amendments (2026-12-01, closure)

Rev 3.3. Records the design AS IMPLEMENTED (waves 1-3, W3b, the mapper wave). Each item is also noted inline in its section.

- **B1 (§3.1)** `StrategyYear` carries `ir`, `ps`, `activityLevies`, `cehr`, `netProceeds` from `YearTaxResult` (review N1).
- **B2 (§3.2)** `params.refresh` sub-object replaces the standalone refresh argument (wave 2 D4). Code authoritative.
- **B3 (§9.3-9.4)** RW-8 component figures and the §9.4 aggregates pinned in `src/runway/project.test.ts`.
- **B4 (§7.1)** NEW RULE, W3b (user decision 2026-12-01): no strategy preselected; one prompt line; calendar, chart and details gated on selection; FATAL independent of the selection.
- **B5 (§7.2 item 4)** Partial failure is not FATAL: successful strategies only in the strip; errored ones omitted in this UI (orchestrator decision, W3b r2 M2); per-strategy errors deferred to the sale-schedule optimizer design.
- **B6 (§0, naming)** `D1`/`D2`/`D3` in review notes are REVIEW ids (W1 review), not SPEC ids. Naming note only.
- **B7 (§3.4)** Empty plan: degenerate span (`project.ts:176`); rows = horizon ∩ span is the empty set; the UI shows the empty state.

Rev 3.2 → 3.3: no decision changed; §3 and §9 values are unchanged.
