# Design — Tax engine (Phase 1, wave 2) — rev 5.12

Status: design only, no code. Contract: SPEC.md Constraints + D1–D15.
Scope: `src/config`, `src/types`, `src/engine`, tests. UI files unchanged.
Goal: for any lot set, sale plan and ClientContext, `simulatePlan` returns per-year results under
PFU and BAREME matching every case in §6 within 0.005 EUR, every rate read from the JSON.

Conventions: EUR; rates as fractions; ISO dates; engine inputs already in EUR (FX is the caller's job,
D11). Engine never imports the JSON (D15b). Internal math unrounded; outputs rounded to the centime (H19).
Float equality appears only in tests (tolerance 0.005).

## 0. Settled decisions

- S1 P\* closed form: Phase 3, not coded in Phase 1. TODO to be edited.
- S2 `legalThreshold` overridable only in the Advanced panel, behind a warning, printed on the sheet.
- S3 Lot/ClientContext types live in Phase 1 (`types/domain.ts`); Phase 2 adds CRUD/persistence only.
- S4 taxYear = income year. The scale in the JSON is the revenus-2025 scale, a PLACEHOLDER (H13).
- S5 schemaVersion = structure only. A law change = a new taxYear file.
- S6 CSG deduction (6.8 %): deductible on income taxed at BAREME, deducted in year N+1, never under PFU
  (art. 154 quinquies II). Scope: qualified fraction under cap, qualified fraction over cap, and the PFU-eligible
  part (`cessionPfuGain + legacyCapitalGainNet`) only when the BAREME option is elected (B4). D19 salary part excluded (H24). Flag F1 lifted.
- S7 Frais professionnels: flat 10 % deduction on annualGrossIncome, non-qualified vest and over-cap
  fraction (not ESPP). Gross amounts stay gross in all inputs (H18).
- S8 PS base for the qualified gain = gross, before the 50 % allowance (`socialLevies.qualifiedBase: "gross"`); the
  allowance applies to IR only. Reformulated H6, doubt flagged by deep review.
- S9 D19 cession regime (LF 2025; source: professional guide 2026 by a CGP firm, co-signed by a tax lawyer,
  cited as "source guide 2026"; [BOFiP] to validate). Cession gains of employee shares (RSU/ESPP) are SALARY
  by default: barème + employee contribution 10 % + CSG/CRDS 9.7 %. Exceptions: (a) the part up to
  `performanceMultiple` (3) x financialPerformance, per lot, is PFU; (b) no loss risk AND held > 2 years:
  whole gain PFU. PFU rates 12.8 % + 18.6 % confirmed by owner. Gains without employment counterpart: out
  of model (H23). Rates 2026, owner-confirmed: PS capital 18.6 %, PFU 31.4 % (12.8 % IR + 18.6 % PS) everywhere.
  The 17.2 % quoted in the guide is the OLD rate: no 17.2 % variant exists in config or hypotheses; a future rate
  change = JSON edit (D15). B4 (rev 5.12): the PFU-vs-barème option (D4) applies only to the PFU-eligible part
  `cessionPfuGain + legacyCapitalGainNet`, default PFU; no systematic double computation (Q1 closed). B3: D19 applies to
  sales inside the horizon only; pre-horizon history is display context, never re-taxed (§3.2 routing).

## 1. File tree (Phase 1, 14 source files + companions)

```
src/
  types/
    rules.ts (+.md)        TaxRules (mirror of JSON), Bracket, DeepPartial, RuleOverrides, enums
    domain.ts (+.md)       RsuLot, EsppLot, Lot, EsppPlan, ClientContext, RealizedGains, FilingStatus
    api.ts (+.md)          SaleEvent, SimulationInput, YearFacts, ResolvedYearRules, YearTaxResult, YearPlanResult, RulesResolver
  config/
    tax-rules-2026.json    data (§2), placeholder scale (H13)
    fields.ts (+.md)           runtime validation primitives + TaxRulesError (§5.1)
    parseCollections.ts (+.md) brackets, CEHR bands, allowance regimes, stress scenarios, hypotheses
    parseTaxRules.ts (+.md)    validator -> TaxRules (§5.1)
    resolveRules.ts (+.md)     applyRuleOverrides (D15c/d), rulesForYear (§4.3)
    rulesets.ts (+.md)         composition root only: parses the JSON into RULESETS
    config.test.ts (+.md)      parse contract, overrides, rulesForYear
  util/
    guards.ts (+.md)           isObject, isIsoDate (shared by config and engine)
  engine/
    validate.ts (+.md)     validateSimulationInput (§5.2)
    gains.ts (+.md)        qualified base + cap split + allowance; non-qualified/ESPP gains; capital gain & netting
    cession.ts (+.md)      D19 split per sale: salary / PFU / legacy, performance budget, loss netting (H20-H26)
    levies.ts (+.md)       capital levies, qualified-fraction levies, activity levies
    household.ts (+.md)    scale per part, flat professional deduction, household IR, TMI, CEHR
    year.ts (+.md)         allocateSales (cap consumed in sale year, D1; D19 split) + computeYear (single result, Q1)
    simulate.ts (+.md)     grouping by year, CSG carry chain (S6), RulesResolver calls
    fixtures.ts (+.md)     test-only fixtures (design §6 default context, lots, helpers)
    reference-t1-t7.test.ts (+.md)   hand-computed cases T1–T7 + D16 (§6)
    reference-t8-t13.test.ts (+.md)  hand-computed cases T8–T13 + couple end-to-end (§6)
    reference-t14-t16.test.ts (+.md) hand-computed cases T14–T16: D19 split, budget, exception (§6)
    arbitrations.test.ts (+.md)      closed arbitrations: availability vs vest year (Q2), realizedGains table (Q3), qualifiedBase knob, fractional sales (Q7), D19 helpers
    household.test.ts (+.md)         marginalRate (TMI, D5)
    validation.test.ts (+.md)        validateSimulationInput contracts (§5.2)
    simulate.test.ts (+.md)          simulatePlan entry point: same-year cap (D1), invalid input rejected
```
Untouched: `App.tsx`, `main.tsx`, `components/DisclaimerBanner.tsx`, `index.css`, `App.test.tsx`.
Config: `"resolveJsonModule": true` in `tsconfig.app.json` (no dependency).
Each `.ts` needs a `.md` companion (dev-workflow.json precommit). Budget: <200 lines/module, <60 lines/function (R4).

## 2. `tax-rules-2026.json` (annotated; the file is strict JSON)

```jsonc
{
  "schemaVersion": 1,                       // structure only (S5)
  "taxYear": 2026,                          // income year (S4)
  "sources": ["service-public barème de l'IR, millésime revenus 2025 — PLACEHOLDER for revenus 2026 (H13)"],
  "legalThreshold": 300000,                 // EUR/yr; qualified acquisition-gain cap, no carry-forward (D3)
  "qualifiedPlan": {
    "allowanceRate": 0.5,                   // IR only (S8); default regime
    "allowanceRegimes": [],                 // inert Phase 1: [{id, ageDateFrom, ageDateTo|null, allowanceRate}]
    "lossTreatment": "realizedCap"          // enum realizedCap | vestBasis (D2, §3.1)
  },
  "socialLevies": {
    "capitalGainsRate": 0.186,              // PS on capital gains (M15)
    "qualifiedFractionRate": 0.186,         // PS on qualified gain (M15, H6)
    "qualifiedBase": "gross",               // enum gross | afterAllowance (S8)
    "activity": {
      "qualifiedOverCap": { "csgCrdsRate": 0.097, "employeeContributionRate": 0.10 },  // H2
      "nonQualified":     { "csgCrdsRate": 0.097, "employeeContributionRate": 0.0 }    // H3, also ESPP unpayrolled (H7)
    }
  },
  "flatTax": { "incomeTaxRate": 0.128 },    // PFU = incomeTaxRate + capitalGainsRate, DERIVED
  "capitalGains": { "regimeDefault": "PFU" }, // option for the PFU-eligible part (cessionPfuGain + legacy), default PFU (B4, H27)
  "cessionRegime": {                        // D19: employee-share cession gains (RSU/ESPP)
    "applicableFromYear": 2025,             // integer; sales dated >= this year use D19 (H21)
    "performanceMultiple": 3,               // PFU fraction <= multiple x financialPerformance, per lot (H20, H26)
    "riskLossHoldingYears": 2,              // exception: lossRiskAbsent AND held > years => whole gain PFU (H22)
    "salaryPart": { "csgCrdsRate": 0.097, "employeeContributionRate": 0.10 }   // H24: no flat deduction, no CSG deduction
  },
  "csgDeductible": {
    "rate": 0.068,                          // S6
    "timing": "nPlusOne"                    // enum nPlusOne | none (H16)
  },
  "incomeTax": {
    "scalePerPart": [                       // PLACEHOLDER values; each tranche has a stable id
      { "id": "t1", "upTo": 11600,  "rate": 0.00 }, { "id": "t2", "upTo": 29579,  "rate": 0.11 },
      { "id": "t3", "upTo": 84577,  "rate": 0.30 }, { "id": "t4", "upTo": 181917, "rate": 0.41 },
      { "id": "t5", "upTo": null,   "rate": 0.45 }
    ],
    "flatProfessionalDeductionRate": 0.10,  // S7, H18 (plafond not modelled)
    "partStep": 0.5,                        // householdParts granularity (H14)
    "baseParts": { "single": 1, "couple": 2 }
  },
  "cehr": {                                 // marginal bands on RFR (H5, H17)
    "single": [{ "id": "c1", "from": 250000, "rate": 0.03 }, { "id": "c2", "from": 500000, "rate": 0.04 }],
    "couple": [{ "id": "c1", "from": 500000, "rate": 0.03 }, { "id": "c2", "from": 1000000, "rate": 0.04 }]
  },
  "espp": { "discountTaxedViaPayrollDefault": true },         // D10
  "yieldDefaults": { "securePct": 0.03, "mediumPct": 0.05, "riskyPct": 0.07 },  // D13
  "stressScenarios": [                                        // D15a, Module 1
    { "id": "drop20", "priceChangePct": -0.20 }, { "id": "drop35", "priceChangePct": -0.35 },
    { "id": "drop50", "priceChangePct": -0.50 }, { "id": "rise30",  "priceChangePct": 0.30 }
  ],
  "fxRateBasis": "spotAtDate",              // enum (H11)
  "hypotheses": [                           // first-class, status pending until validated
    { "id": "H1", "claim": "50 % allowance on qualified gain, IR only", "status": "pending", "source": "BOFiP to cite" }
    // H2..H29 same shape (§8)
  ]
}
```
Law change = new file `tax-rules-2027.json` + one line in `rulesets.ts`.

## 3. Engine API (pure, exact signatures)

```ts
// config/resolveRules.ts
export function applyRuleOverrides(base: TaxRules, overrides: RuleOverrides): EffectiveRules;   // §4.2
export function rulesForYear(rulesets: readonly TaxRules[], year: number): ResolvedYearRules;   // §4.3

// engine/validate.ts
export function validateSimulationInput(input: SimulationInput, rules: TaxRules): void;         // §5.2

// engine/gains.ts
export function capRemainingFor(year: number, ctx: ClientContext, rules: TaxRules): number;
export function qualifiedBase(lot: RsuLot, shares: number, salePrice: number, rules: TaxRules): number;
export function splitAgainstCap(base: number, capRemaining: number, allowanceRate: number): QualifiedSplit;
export function nonQualifiedVestGain(lot: RsuLot, shares: number): number;      // shares * vestPricePerShare, shares = shares - soldShares (D16)
export function esppDiscount(lot: EsppLot, shares: number): number;             // (mv - purchase) * shares, shares = shares - soldShares (D16)
export function capitalGainOnSale(lot: Lot, shares: number, salePrice: number, rules: TaxRules): number;
export function netSameYear(gains: readonly number[]): { net: number; unusedLoss: number };

// engine/cession.ts  (D19)
export interface CessionSplit { salaryGain: number; pfuGain: number; legacyGain: number; budgetUsed: number }
export function financialPerformanceOf(lot: Lot, rules: TaxRules): number;   // lot.financialPerformance ?? acquisition gain of lot (H20)
export function holdingExceeds(acquisitionDate: string, saleDate: string, years: number): boolean;
//   acquisitionDate = acquisitionDateOf(lot) (vestDate RSU / purchaseDate ESPP), NOT the sellable date (§4.1)
//   saleDate strictly after anniversary = acquisitionDate + years; 29/02 anniversary -> 28/02 in non-leap years (H22, doc convention)
export function acquisitionDateOf(lot: Lot): string;   // RSU vestDate / ESPP purchaseDate
export function performanceBudgetLeft(lot: Lot, consumedInHorizon: number, rules: TaxRules): number;
//   max(0, multiple x financialPerformance x (shares - soldShares) / shares - performanceBudgetConsumed - consumedInHorizon)  (B2, H29)
export function cessionRegimeOf(lot: Lot, sale: SaleEvent, cessionGain: number, budgetLeft: number, rules: TaxRules): CessionSplit;
//   post-applicableFromYear sales with cessionGain >= 0 only; allocateSales routes legacy and losses elsewhere
export function netCessionLoss(salarySum: number, pfuSum: number, lossSum: number): { salaryGain: number; pfuGain: number; unusedLoss: number }; // H25

// engine/levies.ts
export function capitalLevies(amount: number, rules: TaxRules): number;
export function qualifiedLevies(amount: number, rules: TaxRules): number;
export function activityLevies(amount: number, rules: TaxRules, kind: "qualifiedOverCap" | "nonQualified"): number;

// engine/household.ts
export function scaleTaxPerPart(incomePerPart: number, scale: readonly Bracket[]): number;
export function householdIncomeTax(taxable: number, parts: number, filing: FilingStatus, rules: TaxRules): number;
//   = parts * scale(taxable / parts)                                   (H14: no half-part cap)
export function salaryBase(grossOther: number, nonQualified: number, overCap: number, espp: number, cessionSalary: number, rules: TaxRules): number;
//   = (grossOther + nonQualified + overCap) * (1 - flatProfessionalDeductionRate) + espp + cessionSalary   (S7, H24: ESPP and cession salary not deducted)
export function marginalRate(incomePerPart: number, scale: readonly Bracket[]): number;   // TMI output
export function cehr(referenceIncome: number, filing: FilingStatus, rules: TaxRules): number;

// engine/year.ts
export function allocateSales(input: SimulationInput, year: number, rules: TaxRules): SaleAllocation;
export function computeYear(facts: YearFacts, rules: TaxRules, ctx: ClientContext): YearTaxResult;   // single result (Q1)

// engine/simulate.ts
export function simulatePlan(input: SimulationInput, resolveRules: RulesResolver): readonly YearPlanResult[];
```

### 3.1 Qualified loss treatment (B1) — one rule per strategy, never both
- `realizedCap` (default): base = `min(vestPrice, salePrice) * shares`. Capital gain of the lot =
  `(salePrice - min(vestPrice, salePrice)) * shares` >= 0. No capital loss from the lot; the loss is realized
  through the reduced base. unusedLoss contribution 0.
- `vestBasis`: base = `vestPrice * shares`. Capital gain = `(salePrice - vestPrice) * shares` (may be negative),
  netted against same-year capital gains; remainder stored as `unusedLoss` (H8).
- Non-qualified capital basis = vestPrice; ESPP capital basis = MV-at-purchase. `lossTreatment` = qualified only.

### 3.2 Formulas (all per taxYear, both regimes)
- Cap split: `withinCapGross = min(base, max(0, capRemaining))`, `overCapGross = base - withinCapGross`,
  `withinCapTaxable = withinCapGross * (1 - allowanceRate)`. overCap = salary, no allowance.
- Salary base: `salaryBase(...)` (S7). ESPP discounts (both payroll flags) and the D19 cession salary part enter the base undeducted (H24).
- Deduction base (S6): `qualifiedWithinCapTaxable + qualifiedOverCapGross + (option BAREME ? pfuEligibleGain : 0)`. D19 salary part excluded (H24).
  `csgDeductibleCarry = rate * deductionBase` if timing = nPlusOne, else 0. Generated in year N, applied in N+1.
- Household taxable base: `salaryBase + qualifiedWithinCapTaxable + (option BAREME ? pfuEligibleGain : 0) - csgCarryIn`.
  `pfuEligibleGain = cessionPfuGain + legacyCapitalGainNet` (B4).
- `ir` = `householdIncomeTax(base) - householdIncomeTax(salaryBase(grossOther,0,0,0,0))`, i.e. attributable,
  baseline excludes events and carry (H12). Option PFU adds `incomeTaxRate * pfuEligibleGain` (12.8 %); option BAREME adds nothing here (already in base).
- `ps` = `pfuEligibleGain * capitalGainsRate + withinCapGross * qualifiedFractionRate` (S8, gross base). PS 18.6 % is the same under both options (H27).
- `activityLevies` = `overCapGross * (0.097+0.10)` + `(nonQualifiedVest + esppUnpayrolled) * 0.097` + `cessionSalaryGain * (0.097+0.10)` (rates from JSON).
- `referenceIncome` (RFR, H17) = `grossOther + nonQualifiedVest + esppPayroll + esppUnpayrolled + withinCapGross + overCapGross + cessionSalaryGain + pfuEligibleGain`.
  CEHR is on this RFR for every regime.
- Pre-horizon acquisition income is ignored (B1, H28): `nonQualifiedVest`, `esppPayroll`, `esppUnpayrolled` count only for lots with
  acquisition year >= `horizonStartYear`. Qualified lots are taxed at sale (D1), so their pre-horizon acquisition still counts at sale.
- D19 routing (`allocateSales`, per lot, saleDate order; S9, B3):
  - Sales are inside the horizon by validation (saleDate year >= `horizonStartYear`). `realizedGains.capitalGains` is display context, never re-taxed; `realizedGains.qualifiedGain` consumes the cap of its year (D1).
  - sale year < `cessionRegime.applicableFromYear` -> `legacyGain = gain`, any sign, taxed under the option like `pfuEligibleGain` (H21).
  - else gain < 0 -> `lossSum += |gain|`, split zero, budget untouched (H25).
  - else if `holdingExceeds(acquisitionDateOf(lot), saleDate, riskLossHoldingYears) && lossRiskAbsent` -> `pfuGain = gain`, budget untouched (H22). The holding counts pre-horizon time (B1).
  - else `pfuGain = min(gain, performanceBudgetLeft(lot, consumedInHorizon))`, `salaryGain = gain - pfuGain`, `consumedInHorizon += pfuGain` (H26).
  - year level, `netCessionLoss`: salary = max(0, salarySum - loss); remaining = max(0, loss - salarySum); pfu = max(0, pfuSum - remaining); unusedLoss = max(0, remaining - pfuSum) (H25).
  - `financialPerformanceOf(lot) = lot.financialPerformance ?? acquisition gain` (RSU vest x shares; ESPP discount x shares, pre-horizon acquisition included as a parameter, not as taxed income) (H20).
- `totalTax = ir + ps + activityLevies + cehr`; `netProceeds = proceeds - totalTax` (net of this year's tax attributable).

## 4. Data model

### 4.1 `types/domain.ts`
```ts
export interface EsppPlan { contributionPct: number; periodMonths: number; discountPct: number; lookback: boolean } // D10, inert Phase 1
interface LotCommon {
  id: string; label: string;
  holder: string;                // informative Phase 1 (M8), grouping in Phase 2
  currency: string;              // ISO 4217; informative, amounts already EUR (D11)
  shares: number;                // integer > 0 (engine); fractional E*TRADE lot quantities are rounded by the importer before commit (etrade §5.5)
  soldShares: number;            // integer, 0 <= soldShares <= shares, sold before the simulation
  availableFromDate: string;     // SELLABLE date, blackout-aware: First Sellable Date only, else the importer default (vest + 365 days RSU / purchase date ESPP; etrade §5.2, completion-ux §13).
                                 // Not equal to vestDate/purchaseDate in general; sales before it are rejected. Vest-year income keys on vestDate/purchaseDate.
  performanceBudgetConsumed?: number;   // OPTIONAL, default 0. B2: EUR of PFU-taxed D19 gain already consumed on this lot BEFORE the horizon; finite >= 0
  lossRiskAbsent?: boolean;      // OPTIONAL, default false. D19 exception input (H22)
  financialPerformance?: number | null;   // OPTIONAL, default null = acquisition gain of the lot (H20); if set, finite >= 0
}
export interface RsuLot extends LotCommon {
  kind: "RSU"; status: "vested" | "unvested";  // unvested = projection input (Phase 3)
  isQualified: boolean;                         // D1
  grantDate: string; vestDate: string;
  ageDate: string | null;                       // inert Phase 1 (M6): selects allowanceRegimes
  purchasePricePerShare: number | null;         // inert Phase 1 (M9): abondement
  plannedSaleYear: number | null;
  vestPricePerShare: number; currentPricePerShare: number;  // EUR
}
export interface EsppLot extends LotCommon {
  kind: "ESPP"; purchaseDate: string;
  purchasePricePerShare: number; marketValueAtPurchasePerShare: number;  // EUR
  offeringStartFmv: number | null;              // inert Phase 1 (M6)
  discountTaxedViaPayroll: boolean;             // D10
  currentPricePerShare: number;
}
export type Lot = RsuLot | EsppLot;             // discriminated on `kind`
export type FilingStatus = "single" | "couple";
export type CapitalGainsRegime = "PFU" | "BAREME";
export interface Yields { securePct: number; mediumPct: number; riskyPct: number }      // D13
// M7: applies to its year only; later years count 0 (H15)
export interface RealizedGains { year: number; qualifiedGain: number; capitalGains: number }   // capitalGains: display only, never re-taxed (B3)
export interface ClientContext {
  filingStatus: FilingStatus;
  householdParts: number;                       // >= baseParts[filing], multiple of partStep (H14)
  annualGrossIncome: number;                    // EUR/yr gross non-RSU, constant across years
  esppExcludedFromGrossIncome: boolean;         // must be true if any payroll ESPP lot exists (§5.2)
  realizedGains: RealizedGains | null;
  yields: Yields;
  capitalGainsOptionByYear: Readonly<Record<number, CapitalGainsRegime>>;   // B4: option for the PFU-eligible part; absent -> capitalGains.regimeDefault (PFU)
}
```

### 4.2 `types/rules.ts` and overrides (D15c, B6, #6)
- `TaxRules` mirrors the JSON 1:1 (`Bracket = {id; upTo: number|null; rate}`, `Hypothesis`, enums).
- `DeepPartial<T>` recursive; arrays of `{id}` objects use `CollectionOverride<T>`:
  ```ts
  export type CollectionOverride<T extends { id: string }> =
    | readonly (Partial<T> & { id: string })[]      // patch by id: merge entry, unknown id = TaxRulesError
    | { replaceAll: readonly T[] };                 // whole-collection replacement (insertion possible)
  export type RuleOverrides = DeepPartial<Omit<TaxRules, "scalePerPart" | "cehr" | "allowanceRegimes" | "stressScenarios" | "hypotheses">> & {
    incomeTax?: { scalePerPart?: CollectionOverride<Bracket> };  /* ...same pattern for cehr, allowanceRegimes, stressScenarios, hypotheses */
  };
  ```
- Merge: objects deep-merge; scalars replace; `schemaVersion` and `taxYear` not overridable (TaxRulesError).
- Result re-validated by `parseTaxRules`. `EffectiveRules = { rules; overriddenPaths }`.
- Stored per base taxYear: `Record<number, RuleOverrides>`. Reset one parameter = remove that leaf.

### 4.3 `rulesForYear(rulesets, year)` (B2, #9)
1. Empty `rulesets` -> `TaxRulesError` (never silent).
2. Exact `taxYear === year` -> frozen false, noRulesForYear false.
3. Else max `taxYear <= year` -> frozen true, noRulesForYear false.
4. Else (year before every ruleset): the most recent available (max taxYear) -> frozen true, noRulesForYear true.
`frozenAssumption = taxYear !== year`. Printed on the sheet.

### 4.4 `types/api.ts`
```ts
export interface SaleEvent { lotId: string; saleDate: string; shares: number; salePricePerShare: number }
export interface SimulationInput { lots: readonly Lot[]; sales: readonly SaleEvent[]; context: ClientContext; horizonStartYear: number }   // B1/B3: first simulated year (integer)
export interface ResolvedYearRules { rules: TaxRules; taxYear: number; frozenAssumption: boolean; noRulesForYear: boolean }
export type RulesResolver = (year: number) => ResolvedYearRules;
export interface YearFacts {                    // aggregates only (year.ts input)
  year: number;
  grossOther: number;                           // ClientContext.annualGrossIncome
  nonQualifiedVest: number;                     // salary; deduction-eligible; CSG/CRDS levy base
  esppPayroll: number;                          // salary base, undeducted, no levy
  esppUnpayrolled: number;                      // salary base, undeducted, CSG/CRDS levy base (H7)
  withinCapGross: number;                       // qualified pre-allowance (PS base, RFR)
  withinCapTaxable: number;                     // after allowance (IR base, deduction base)
  overCapGross: number;                         // salary, deduction-eligible, activity levy base
  cessionSalaryGain: number;                    // D19 salary part after loss netting (H25); barème base, CSG/CRDS + 10 % (H24)
  cessionPfuGain: number;                       // D19 PFU part after loss netting; PFU 31.4 %, never in barème base
  legacyCapitalGainNet: number;                 // sales before applicableFromYear only; option per capitalGainsOptionByYear (H21)
  unusedLoss: number;                           // residual loss after D19 and legacy netting (H8, H25)
  proceeds: number;                             // sum of sale prices in year
  acquisitionGain: number;                      // sum of qualified bases, pre-split
  capConsumed: number;                          // sum of withinCapGross this year
  priorCapConsumed: number;                     // RealizedGains.qualifiedGain when year matches, else 0
  csgCarryIn: number;                           // deduction from N-1 (qualified fraction; PFU-eligible part under BAREME option only, H24/B4)
}
export interface YearTaxResult {
  year: number; rulesTaxYear: number; frozenAssumption: boolean; noRulesForYear: boolean;
  regime: CapitalGainsRegime;                   // B4: option applied to pfuEligibleGain (default PFU); no double computation
  salaryBase: number; householdTaxableBase: number;
  ir: number; ps: number; activityLevies: number; cehr: number;
  referenceIncome: number;                      // RFR (H17)
  totalTax: number; proceeds: number; netProceeds: number;
  acquisitionGain: number; capConsumed: number; unusedLoss: number;
  cessionSalaryGain: number; cessionPfuGain: number; legacyCapitalGainNet: number;
  csgDeductibleCarry: number;                   // generated in N, applied in N+1 (H16, S6, §3.2)
}
export interface YearPlanResult {
  year: number; result: YearTaxResult;
  pendingCsgCarry: number;                      // only on the last year: generated, not applied in the horizon
}
```
`csgDeductibleCarry` is generated from the qualified fraction (S6) and from legacy capital gains under BAREME only; never from D19 cession gains (H24).

## 5. Contracts

### 5.1 `parseTaxRules(raw: unknown): TaxRules` — throws `TaxRulesError(path, reason)`, path like `incomeTax.scalePerPart[2].upTo`
- Strict keys: unknown key anywhere = error.
- `schemaVersion === 1`; `taxYear` integer; `sources` non-empty.
- Every rate in [0, 1] and finite; EUR amounts finite >= 0; `legalThreshold` > 0.
- `scalePerPart`: >= 1 entry; unique ids; `upTo` strictly increasing; exactly one `null`, last only.
- `cehr.single` / `cehr.couple`: unique ids; `from` strictly increasing; rates in [0, 1].
- `partStep` in (0, 1]; `baseParts` integers >= 1.
- Enums exact: `lossTreatment`, `regimeDefault`, `socialLevies.qualifiedBase`, `csgDeductible.timing`, `fxRateBasis`, hypothesis `status` (`pending` | `validated`).
- Dates ISO `yyyy-mm-dd`; `allowanceRegimes`: `ageDateFrom <= ageDateTo` when set.
- `hypotheses`: unique ids; non-empty `claim` and `source`.
- `cessionRegime`: `applicableFromYear` integer; `performanceMultiple` finite >= 0; `riskLossHoldingYears` finite > 0; `salaryPart` rates in [0, 1].
- Success returns the typed object; no partial result.

### 5.2 `validateSimulationInput(input, rules): void` — throws on first violation, message names the lot/sale id
- Lot ids unique; each sale `lotId` exists.
- `shares` and `soldShares` are integers (lot level): `shares` > 0, 0 <= soldShares <= shares. Fractional lot quantities are rounded by the importer, never by the engine.
- Sale `shares` finite > 0 (fractional allowed, precision 1e-6); cumulative sale shares per lot <= shares - soldShares (saleDate order, tolerance 1e-6).
- `saleDate >= lot.availableFromDate` (sellable date, blackout-aware); all dates valid ISO.
- Prices (purchase, MV, vest, sale, current) finite and >= 0.
- `householdParts >= baseParts[filingStatus]` and a multiple of `partStep` (#7).
- `annualGrossIncome` finite >= 0.
- ESPP: if any lot has `kind = ESPP` and `discountTaxedViaPayroll = true`, then `esppExcludedFromGrossIncome` must be `true` (#5, anti double count).
- Optional lot fields with defaults: `lossRiskAbsent` (default false), `financialPerformance` (default null = acquisition gain; if set, finite >= 0), `performanceBudgetConsumed` (default 0; finite >= 0). Absent = default; present = validated.
- `horizonStartYear` integer; every sale year >= `horizonStartYear` (pre-horizon sales belong to `realizedGains`, not to `sales`).
- `capitalGainsOptionByYear` values in {PFU, BAREME}.

## 6. Reference tests (hand-computed)

Default: single, 1 part, grossOther 60,000 (so salary base 54,000), PFU, no realizedGains, placeholder scale.
Scale tool: IR(54,000) = 9,303.99; IR(94,000) = 22,340.52; IR(104,000) = 26,440.52; IR(144,000) = 42,840.52; IR(294,000) = 108,823.84.
Format: inputs → expected → calc. Each item: ir = attributable IR including PFU 12.8 %.

- **T1 qualified under cap (PFU).** RSU qualified, 1,000 sh, vest 100, sale 150, 2026.
  base 100,000; withinCapGross 100,000; taxable 50,000; overCap 0.
  - ir = (IR(104,000) − IR(54,000)) + 0.128×50,000 = 17,136.53 + 6,400.00 = **23,536.53**.
  - ps = 100,000×0.186 (gross qualified, S8) + 50,000×0.186 (capital) = 18,600.00 + 9,300.00 = **27,900.00**.
  - activity 0. RFR = 60,000 + 100,000 + 50,000 = 210,000 < 250,000 → cehr **0**.
  - **totalTax 51,436.53**; net 150,000 − 51,436.53 = **98,563.47**.
  - csgDeductibleCarry (2027) = 0.068×50,000 = **3,400.00** (qualified fraction, under PFU too, S6).
  - D19: cession gain 50,000 ≤ 3 × 100,000 (performance = acquisition gain) → PFU 50,000, inside the totals above. Unchanged vs rev 2.4.
- **T2 cap overflow (salary regime).** Qualified 4,000 sh, vest 100, sale 100, 2026.
  base 400,000 → withinCapGross 300,000, taxable 150,000; overCapGross 100,000.
  - salaryBase = (60,000 + 100,000) × 0.9 = 144,000; householdTaxableBase = 144,000 + 150,000 = 294,000.
  - ir = IR(294,000) − IR(54,000) = 108,823.84 − 9,303.99 = **99,519.85**.
  - ps = 300,000×0.186 = **55,800.00**; activity = 100,000×0.197 = **19,700.00**.
  - RFR = 60,000 + 300,000 + 100,000 = 460,000 → cehr = 0.03×(460,000 − 250,000) = **6,300.00**.
  - **totalTax 181,319.85**; net 400,000 − 181,319.85 = **218,680.15**.
  - csgDeductibleCarry = 0.068×(150,000 + 100,000) = **17,000.00**.
- **T3 cap already consumed (unit, splitAgainstCap).** base 100,000; capRemaining 300,000 − 250,000 = 50,000 →
  withinCapGross **50,000**, overCapGross **50,000**, withinCapTaxable 25,000.
- **T4 non-qualified.** RSU non-qualified, 1,000 sh, vest 100 (2026), sold 150 (2027).
  - 2026: nonQualifiedVest 100,000; salaryBase = (60,000 + 100,000) × 0.9 = 144,000.
    ir = IR(144,000) − IR(54,000) = 42,840.52 − 9,303.99 = **33,536.53**; activity = 100,000×0.097 = **9,700.00**;
    RFR 160,000 → cehr 0; **total 43,236.53**; carry 0 (no qualified, no capital).
  - 2027 (taxYear 2026 rules, frozen true): cession gain (150 − 100)×1,000 = 50,000 ≤ 3 × 100,000 budget (D19) → PFU: ir 6,400.00 + ps 9,300.00 =
    **15,700.00**; RFR 110,000 → cehr 0. Sum **58,936.53**.
- **T5 ESPP, discountTaxedViaPayroll true.** 500 sh, purchase 80, MV 100 (2026); sale 120 (2027).
  - Discount (100 − 80)×500 = 10,000 in esppPayroll; salaryBase = 54,000 + 10,000 = 64,000 (undeducted, S7).
    ir = IR(64,000) − IR(54,000) = 12,303.99 − 9,303.99 = **3,000.00**; activity 0; RFR 70,000 → cehr 0.
  - 2027: D19 cession gain (120 − 100)×500 = 10,000 ≤ 3 × 10,000 budget → PFU **3,140.00** (ir 1,280.00 + ps 1,860.00).
  - Total **6,140.00**. Requires `esppExcludedFromGrossIncome = true` (§5.2).
- **T6 ESPP, discountTaxedViaPayroll false.** Same lot. 2026: ir 3,000.00 + activity 10,000×0.097 = **3,970.00**;
  2027 **3,140.00**. Total **7,110.00** (delta 970.00, H7).
- **T7 moins-value, default realizedCap.** RSU qualified, 1,000 sh, vest 100, sale 80, 2026.
  base min(100,000; 80,000) = 80,000 → taxable 40,000; householdTaxableBase = 54,000 + 40,000 = 94,000.
  - ir = IR(94,000) − IR(54,000) = 22,340.52 − 9,303.99 = **13,036.53**; ps = 80,000×0.186 = **14,880.00**.
  - Capital on the lot = (80 − 80)×1,000 = 0; **unusedLoss 0** (B1).
  - RFR 140,000 → cehr 0. **totalTax 27,916.53**; net 80,000 − 27,916.53 = **52,083.47**.
  - csgDeductibleCarry = 0.068×40,000 = **2,720.00**.
- **T8 ESPP, discount 0: D19 default = salary.** ESPP 1,000 sh, purchase 100 = MV 100 (discount 0 → performance 0, budget 0),
  purchaseDate 2025-06-01, sale 150 on 2026-03-01 (held < 2 years, no exception); single, 60,000.
  - Cession gain (150 − 100)×1,000 = 50,000; budget 0 → pfuGain 0, **salaryGain 50,000**.
  - salaryBase = 54,000 + 50,000 = 104,000 (cession salary undeducted, H24); ir = IR(104,000) − IR(54,000) = 26,440.52 − 9,303.99 = **17,136.53**.
  - activity = 50,000×(0.097 + 0.10) = **9,850.00**; ps 0; RFR = 60,000 + 50,000 = 110,000 → cehr 0; carry 0.
  - **totalTax 26,986.53**; net 150,000 − 26,986.53 = **123,013.47**.
  - Replaces the rev 2.4 PFU-vs-barème case (delta 10,736.53): for employee shares that choice no longer exists (D19, H21).
- **T9 CEHR couple.** couple, 2 parts, grossOther 1,200,000, no RSU.
  - Salary base = 1,200,000 × 0.9 = 1,080,000 → per part 540,000:
    scale = 1,977.69 + 16,499.40 + 39,909.40 + 358,083×0.45 (161,137.35) = 219,523.84; ir = 2 × 219,523.84 = **439,047.68**.
  - RFR = 1,200,000 → cehr = 0.03×500,000 + 0.04×200,000 = **23,000.00**.
- **T10 family parts (H14, no cap).** couple, 2.5 parts.
  - Income 60,000: per part 54,000/2.5 = 21,600 → scale (21,600 − 11,600)×0.11 = 1,100.00 → ×2.5 = **2,750.00**.
  - Income 90,000: per part 81,000/2.5 = 32,400 → 1,977.69 + 2,821×0.30 = 2,823.99 → ×2.5 = **7,059.98** (7,059.975 rounded).
    Legal rule (H14, Phase 3+) would give 2×scale(40,500) − 1,807 = 10,507.98 − 1,807 = **8,700.98**: simplified figure understates by 1,641.00.
- **T11 config.** `rulesForYear([2026], 2025)` → taxYear 2026, frozen true, noRulesForYear true.
  `rulesForYear([2026], 2027)` → frozen true, noRulesForYear false. `rulesForYear([2026], 2026)` → frozen false.
  `rulesForYear([], 2026)` → TaxRulesError.
  `applyRuleOverrides(base, {legalThreshold: 250000})` → 250,000, base object untouched, overriddenPaths = ["legalThreshold"].
  `scalePerPart: [{id: "t9", rate: 0.5}]` (patch, unknown id) → TaxRulesError.
  `scalePerPart: {replaceAll: [...5 brackets + new t2b]}` → accepted when ordering valid; ordering violation → TaxRulesError.
  `{schemaVersion: 2}` → TaxRulesError.
  `{cessionRegime: {performanceMultiple: 2}}` → overriddenPaths = ["cessionRegime.performanceMultiple"]; the budget of every lot halves.
- **T12 mixed, realizedCap vs vestBasis (D19).** RSU qualified 1,000 sh, vest 100 (vestDate 2023-01-01), sale 80 (2026-06-01);
  ESPP 1,000 sh, purchase 100 = MV 100, purchaseDate 2025-06-01, sale 150 (2026-03-01) → cession gain 50,000, budget 0 → salary. Single, 60,000.
  - `realizedCap`: qualified base min(100; 80)×1,000 = 80,000 → taxable 40,000; RSU cession gain 0; ESPP salary 50,000.
    salaryBase 104,000; householdTaxableBase 144,000 → ir = IR(144,000) − IR(54,000) = 42,840.52 − 9,303.99 = **33,536.53**;
    ps = 80,000×0.186 = **14,880.00**; activity = 50,000×0.197 = **9,850.00**; RFR 190,000 → cehr 0.
    **totalTax 58,266.53**; net 230,000 − 58,266.53 = **171,733.47**; carry = 0.068×40,000 = **2,720.00**.
  - `vestBasis`: qualified base 100,000 → taxable 50,000; RSU cession gain (80 − 100)×1,000 = −20,000; netCessionLoss (H25):
    salary = 50,000 − 20,000 = 30,000, pfu 0, unusedLoss 0. salaryBase 84,000; householdTaxableBase 84,000 + 50,000 = 134,000 →
    ir = IR(134,000) − IR(54,000) = 38,740.52 − 9,303.99 = **29,436.53**; ps = 100,000×0.186 = **18,600.00**;
    activity = 30,000×0.197 = **5,910.00**; RFR 190,000 → cehr 0. **totalTax 53,946.53**; net 230,000 − 53,946.53 = **176,053.47**;
    carry = 0.068×50,000 = **3,400.00**.
  - The loss is counted once (salary netting), never also in the base. vestBasis is 4,320.00 cheaper here; rev 2.4 had the reverse order.
- **T13 multi-year CSG deduction (N+1).** Lot of T1 (RSU qualified, vest 100, sale 150, 2026: totalTax 51,436.53, carry 3,400.00).
  Then 2027: grossOther 60,000, no events, taxYear 2026 rules (frozen).
  - 2027: salaryBase 54,000; householdTaxableBase = 54,000 − 3,400 = 50,600; ir = IR(50,600) − IR(54,000) = 8,283.99 − 9,303.99 = **−1,020.00**
    (3,400 × 0.30); total 2027 **−1,020.00**.
  - Horizon total **50,416.53** (51,436.53 − 1,020.00). With `timing: none`: 2027 = 0, horizon **51,436.53**. Benefit of N+1 = **1,020.00**.
  - 2026 totalTax is unchanged by the deduction (not applied in N). A negative year total is a benefit attributable to the N−1 choice (H16).
- **T14 cession gain above 3× performance (split).** ESPP 1,000 sh, purchase 100, MV 110 → discount 10,000 (payroll true) →
  financialPerformance 10,000 (remaining shares 1,000/1,000), budget 3 × 10,000 = 30,000; purchaseDate 2025-06-01 (pre-horizon, B1);
  sale 1,000 sh at 200 on 2026-03-01 (held < 2 years). horizonStartYear 2026. Single, 60,000.
  - Cession gain (200 − 110)×1,000 = 90,000. PFU part min(90,000; 30,000 − 0) = **30,000**; salary part 90,000 − 30,000 = **60,000**.
  - Pre-horizon discount 10,000 is NOT in the salary base (B1; already taxed in the 2025 payroll).
  - salaryBase = 54,000 + cession salary 60,000 = 114,000 → ir_salary = IR(114,000) − IR(54,000) = 30,540.52 − 9,303.99 = **21,236.53**.
  - PFU (option default): ir 0.128×30,000 = **3,840.00**; ps 0.186×30,000 = **5,580.00**.
  - activity = 60,000×0.197 = **11,820.00**; RFR = 60,000 + 60,000 + 30,000 = 150,000 → cehr 0.
  - **totalTax 42,476.53** (21,236.53 + 3,840.00 + 5,580.00 + 11,820.00); net 200,000 − 42,476.53 = **157,523.47**.
  - The ≤ side of the boundary is covered by T5 (10,000 ≤ 30,000 → fully PFU).
- **T15 exception: no loss risk and held > 2 years.** ESPP 1,000 sh, purchase 80, MV 100 → discount 20,000 (pre-horizon, B1), budget 60,000;
  purchaseDate 2023-01-01; sale 1,000 sh at 200 on 2026-06-01 (holding 3.4 years, counted from the pre-horizon purchase); lossRiskAbsent true. Single, 60,000.
  - Cession gain (200 − 100)×1,000 = 100,000 → whole gain PFU; budget not consumed (exception overrides the 60,000 budget).
  - salaryBase = 54,000 (no in-horizon salary item) → ir_salary = 0.
  - PFU: ir 0.128×100,000 = **12,800.00**; ps 0.186×100,000 = **18,600.00**; activity 0; RFR = 60,000 + 100,000 = 160,000 → cehr 0.
  - **totalTax 31,400.00**; net 200,000 − 31,400 = **168,600.00**.
- **T16 two sales of one lot, budget partly used.** Same lot as T14 (ESPP 1,000 sh, MV 110, purchase 100, discount 10,000, budget 30,000,
  purchase 2025-06-01). Sale A 2026-03-01: 200 sh at 200. Sale B 2027-03-01: 500 sh at 200 (holding 1.75 years at B: no exception). Single, 60,000.
  - 2026: gain 200×90 = 18,000 ≤ budget 30,000 → PFU 18,000; consumedInHorizon 18,000; salary 0.
    ir = 0.128×18,000 = **2,304.00**; ps = 18,000×0.186 = **3,348.00**; RFR 78,000 → cehr 0; **total 5,652.00**; net 40,000 − 5,652 = **34,348.00**.
  - 2027: gain 500×90 = 45,000; budget left = 30,000 − 18,000 = **12,000** → PFU 12,000, salary 33,000.
    salaryBase = 54,000 + 33,000 = 87,000 → ir_salary = IR(87,000) − IR(54,000) = 19,470.52 − 9,303.99 = **10,166.53**;
    PFU ir 0.128×12,000 = **1,536.00**; ps 12,000×0.186 = **2,232.00**; activity 33,000×0.197 = **6,501.00**; RFR 105,000 → cehr 0.
    **total 20,435.53**; net 100,000 − 20,435.53 = **79,564.47**.
  - Horizon total **26,087.53**. Without the cross-year budget (a naive per-sale budget of 30,000) 2027 would give PFU 30,000: the consumed budget is what makes the 2027 split (B2).
- **T1-option (illustration, not a numbered test).** T1 with `capitalGainsOption = BAREME` on the PFU-eligible part (50,000):
  base = 54,000 + 50,000 (qualified taxable) + 50,000 (PFU-eligible part) = 154,000 → ir = IR(154,000) − IR(54,000) = 46,940.52 − 9,303.99 = **37,636.53** (instead of 23,536.53 under PFU);
  ps unchanged 9,300.00 + 18,600.00 (qualified) → **total 65,536.53** vs 51,436.53 under PFU (+14,100.00); CSG carry 0.068×100,000 = **6,800.00** in 2027.
  Under PFU, the same 50,000 is taxed at 31.4 % flat; under BAREME it reaches the 41 % bracket. The default is PFU (B4).

  - T15b contrast, lossRiskAbsent false (same lot): budget 60,000 → PFU 60,000, salary 40,000 → salaryBase 94,000 (54,000 + 40,000),
    ir_salary = IR(94,000) − IR(54,000) = 22,340.52 − 9,303.99 = 13,036.53;
    PFU ir 0.128×60,000 = 7,680.00 + ps 0.186×60,000 = 11,160.00; activity 40,000×0.197 = 7,880.00;
    RFR 160,000 → cehr 0. **totalTax 39,756.53**; net 160,243.47. The exception is worth 39,756.53 − 31,400.00 = **8,356.53**.

Module 3 closed form `P* = ((V_A+K)/n − τV)/(1−τ)`: Phase 3 (S1), not in these tests.

## 7. Risks, blast radius, rollback

- Blast radius: new files plus the tsconfig flag; no existing caller affected.
- Risk: placeholder scale (H13). Mitigation: pending hypothesis, UI badge and sheet line; swap = JSON edit.
- Risk: H14 understates family tax (T10). Mitigation: shown on UI and sheet; the legal cap is Phase 3+.
- Risk: H7/H16/H17/H18 scope (ESPP, salary CSG rate, RFR simplification). Mitigation: each is a JSON flag or
  pending hypothesis, visible in the sheet.
- Risk (first source of error): the performance definition (H20) sets the PFU/salary split. A wrong default moves tax between 31.4 % and barème + 19.7 %.
  Mitigation: per-lot field, "hypothèse non validée" badge on UI and printed sheet (D15d); T14/T15 pin the mechanics, not the definition.
- Risk: D19 salary part makes the Module 2 runway progressive; per-year tax depends on sale timing. Mitigation: simulatePlan sees D19 directly (single path).
- Risk: CGP overrides break law consistency. Mitigation: `parseTaxRules` re-runs on every override set; strict keys.
- Rollback: delete new files in `src/config`, `src/types`, `src/engine`, tests, and the tsconfig flag.

## 8. Hypotheses [BOFiP] (first-class in JSON, status pending)

- H1 Qualified gain allowance 50 % applies to income tax only (S8).
- H2 Over-cap fraction: salary; CSG/CRDS 9.7 % + employee contribution 10 %.
- H3 Non-qualified vest gain: CSG/CRDS 9.7 %, no employee contribution.
- H4 Deductible CSG scope = qualified fraction (both regimes) and the PFU-eligible part only under the BAREME option (S6, B4); never D19 salary part (H24).
- H5 CEHR marginal bands; couple thresholds doubled (500k/1M); base = RFR (H17).
- H6 PS base for the qualified gain = gross, before allowance (S8, deep review doubt).
- H7 ESPP payroll=true: discount in salary base, undeducted, no levy; false: CSG/CRDS 9.7 % added.
- H8 Capital losses: same-year netting only, remainder stored as unusedLoss, no carry-forward.
- H9 No AGE-date allowance regime for 2026 (`allowanceRegimes: []`).
- H10 Parent-isolé and single-parent rules not modelled.
- H11 `fxRateBasis` default spotAtDate.
- H12 Attributable IR = with-events (incl. carry) minus baseline (other income only, flat-deducted).
- H13 Revenus-2026 scale pending official publication; values = revenus-2025 scale (placeholder).
- H14 Family quotient simplified: uniform division, no half-part cap.
- H15 `realizedGains` applies to its year only; later years count 0.
- H16 CSG deduction timing: deducted in N+1 from the base of N+1, not in N; `timing: none` disables. Salary-item deduction uses the same 6.8 % in this model; a different salary rate is not modelled.
- H17 RFR simplified: gross items (flat professional deduction and CSG deduction not applied); legacy capital gains, D19 PFU part and D19 salary part included; CDHR outside the model.
- H18 Flat professional deduction 10 % on annualGrossIncome, non-qualified and over-cap; ESPP excluded; the statutory cap is not modelled.
- H19 Amounts rounded to the centime at output (half away from zero); legal rounding of income tax to the euro not modelled.
- H20 D19 `financialPerformance` = acquisition gain of the lot (RSU vest x shares; ESPP discount x shares) when null. Statutory definition not sourced; per-lot parameter.
- H21 D19 applies to cession sales dated >= `cessionRegime.applicableFromYear` (2025) inside the horizon; earlier sales in the horizon take the legacy path (any sign, same option switch as `pfuEligibleGain`). Pre-horizon history stays display context (B3). Applicability to 2026 sales rests on the guide's statement that LF 2025 applies.
- H22 Exception (b): "no loss risk" is an undefined legal notion, modelled as the optional lot input `lossRiskAbsent` (default false). Holding = strictly more than `riskLossHoldingYears` (2) from the acquisition date (vestDate / purchaseDate, may be pre-horizon; NOT the sellable date). Anniversary convention: 29 Feb → 28 Feb in non-leap years [doc convention, to validate]. When it applies the whole gain is PFU and overrides the budget.
- H23 Gains without employment counterpart (PFU + CEHR/CDHR): not modelled; every lot in this app is employment-linked.
- H24 D19 salary part: barème base, undeducted (no flat 10 % deduction, no CSG 6.8 % deduction in N+1), no 50 % allowance; levies CSG/CRDS 9.7 % + employee contribution 10 %.
- H25 Loss netting order (vestBasis negative cession gain): against the same-year salary part first, then the PFU part, residual to unusedLoss (H8). Legacy losses netted as before. The loss also reduces the salary part's 19.7 % levy base (implicit in T12; not sourced in law: BADGE "hypothèse non validée").
- H26 Performance budget is cumulative per lot in saleDate order within the horizon, not per year and not pro-rata per share. The budget base (multiple x financialPerformance x remaining shares / shares) is fixed at horizon start (H29). Alternative untested.
- H27 PFU-vs-barème option (B4) applies only to `pfuEligibleGain` (PFU-eligible part, art. 200 A); PS 18.6 % and CSG deduction 6.8 % apply under both options as modelled. Default PFU.
- H28 Pre-horizon acquisition income (ESPP discount, non-qualified vest gain) was taxed in its own year and is ignored by the engine (B1); a qualified lot's pre-horizon acquisition is still taxed at its in-horizon sale (D1). Pre-horizon payroll history lives in the G&L, not in the engine.
- H29 `performanceBudgetConsumed` = PFU-taxed D19 gain already consumed on the lot before the horizon; budget left = multiple x financialPerformance x (shares − soldShares) / shares − performanceBudgetConsumed − consumedInHorizon (B2).

Flags: F1 closed by S6. F2/F3 closed — arbitrated by deep re-validation (2026-11-28): rev 2.4 values correct (T1 51 436.53; T8 BARÈME total 26 436.53); deep's earlier figures were miscomputed/stale.
D19 (rev 5.12): source is a professional guide, not BOFiP; every D19 item (H20–H29) is pending [BOFiP]. T8/T12/T13 values above supersede rev 2.4. Rates 2026: PS 18.6 %, PFU 31.4 % (owner-confirmed); no 17.2 % variant.

## 9. Open questions (rev 5.12)

1. **Q1 — closed by B4.** One result per year; the PFU-vs-barème option applies only to `pfuEligibleGain`, default PFU; no systematic double computation. SPEC D4 wording to be amended accordingly.
2. **Q2 — H20 definition before build.** The default `financialPerformance` (acquisition gain of the lot) is an assumption; the guide's definition is not yet sourced. Recommended: build with the default and the pending badge; the first source of error is this parameter.

