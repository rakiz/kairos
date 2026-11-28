# Design — Tax engine (Phase 1, wave 2) — rev 2.4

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
  (art. 154 quinquies II). Scope: qualified fraction under cap, qualified fraction over cap, and capital
  gain under BAREME. Flag F1 lifted.
- S7 Frais professionnels: flat 10 % deduction on annualGrossIncome, non-qualified vest and over-cap
  fraction (not ESPP). Gross amounts stay gross in all inputs (H18).
- S8 PS base for the qualified gain = gross, before the 50 % allowance (`socialLevies.qualifiedBase: "gross"`); the
  allowance applies to IR only. Reformulated H6, doubt flagged by deep review.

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
    levies.ts (+.md)       capital levies, qualified-fraction levies, activity levies
    household.ts (+.md)    scale per part, flat professional deduction, household IR, TMI, CEHR
    year.ts (+.md)         allocateSales (cap consumed in sale year, D1) + computeYear (both regimes, D4)
    simulate.ts (+.md)     grouping by year, CSG carry chain (S6), RulesResolver calls
    fixtures.ts (+.md)     test-only fixtures (design §6 default context, lots, helpers)
    reference-t1-t7.test.ts (+.md)   hand-computed cases T1–T7 + D16 (§6)
    reference-t8-t13.test.ts (+.md)  hand-computed cases T8–T13 + couple end-to-end (§6)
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
  "capitalGains": { "regimeDefault": "PFU" }, // enum PFU | BAREME (D4)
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
    // H2..H19 same shape (§8)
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

// engine/levies.ts
export function capitalLevies(amount: number, rules: TaxRules): number;
export function qualifiedLevies(amount: number, rules: TaxRules): number;
export function activityLevies(amount: number, rules: TaxRules, kind: "qualifiedOverCap" | "nonQualified"): number;

// engine/household.ts
export function scaleTaxPerPart(incomePerPart: number, scale: readonly Bracket[]): number;
export function householdIncomeTax(taxable: number, parts: number, filing: FilingStatus, rules: TaxRules): number;
//   = parts * scale(taxable / parts)                                   (H14: no half-part cap)
export function salaryBase(grossOther: number, nonQualified: number, overCap: number, espp: number, rules: TaxRules): number;
//   = (grossOther + nonQualified + overCap) * (1 - flatProfessionalDeductionRate) + espp   (S7: ESPP not deducted)
export function marginalRate(incomePerPart: number, scale: readonly Bracket[]): number;   // TMI output
export function cehr(referenceIncome: number, filing: FilingStatus, rules: TaxRules): number;

// engine/year.ts
export function allocateSales(input: SimulationInput, year: number, rules: TaxRules): SaleAllocation;
export function computeYear(facts: YearFacts, rules: TaxRules, ctx: ClientContext): Record<CapitalGainsRegime, YearTaxResult>;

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
- Salary base: `salaryBase(...)` (S7). ESPP discounts (both payroll flags) enter the base undeducted.
- Deduction base (S6): `qualifiedWithinCapTaxable + qualifiedOverCapGross + (BAREME ? capitalGainNet : 0)`.
  `csgDeductibleCarry = rate * deductionBase` if timing = nPlusOne, else 0. Generated in year N, applied in N+1.
- Household taxable base: `salaryBase + qualifiedWithinCapTaxable + (BAREME ? capitalGainNet : 0) - csgCarryIn`.
- `ir` = `householdIncomeTax(base) - householdIncomeTax(salaryBase(grossOther,0,0,0))`, i.e. attributable,
  baseline excludes events and carry (H12). PFU adds `incomeTaxRate * capitalGainNet`.
- `ps` = `capitalGainNet * capitalGainsRate + qualifiedGrossBase * qualifiedFractionRate`, qualifiedGrossBase = gross (S8).
- `activityLevies` = `overCapGross * (0.097+0.10)` + `(nonQualifiedVest + esppUnpayrolled) * 0.097` (rates from JSON).
- `referenceIncome` (RFR, H17) = `grossOther + nonQualifiedVest + espp (both) + withinCapGross + overCapGross + capitalGainNet`.
  CEHR is on this RFR for every regime.
- `totalTax = ir + ps + activityLevies + cehr`; `netProceeds = proceeds - totalTax` (net of this year's tax attributable).

## 4. Data model

### 4.1 `types/domain.ts`
```ts
export interface EsppPlan { contributionPct: number; periodMonths: number; discountPct: number; lookback: boolean } // D10, inert Phase 1
interface LotCommon {
  id: string; label: string;
  holder: string;                // informative Phase 1 (M8), grouping in Phase 2
  currency: string;              // ISO 4217; informative, amounts already EUR (D11)
  shares: number;                // integer > 0
  soldShares: number;            // integer, 0 <= soldShares <= shares, sold before the simulation
  availableFromDate: string;     // RSU vestDate / ESPP purchaseDate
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
export interface RealizedGains { year: number; qualifiedGain: number; capitalGains: number }
export interface ClientContext {
  filingStatus: FilingStatus;
  householdParts: number;                       // >= baseParts[filing], multiple of partStep (H14)
  annualGrossIncome: number;                    // EUR/yr gross non-RSU, constant across years
  esppExcludedFromGrossIncome: boolean;         // must be true if any payroll ESPP lot exists (§5.2)
  realizedGains: RealizedGains | null;
  yields: Yields;
  regimeByYear: Readonly<Record<number, CapitalGainsRegime>>;   // absent -> regimeDefault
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
export interface SimulationInput { lots: readonly Lot[]; sales: readonly SaleEvent[]; context: ClientContext }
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
  capitalGainNet: number;                       // netSameYear, >= 0
  unusedLoss: number;                           // vestBasis only (H8)
  proceeds: number;                             // sum of sale prices in year
  acquisitionGain: number;                      // sum of qualified bases, pre-split
  capConsumed: number;                          // sum of withinCapGross this year
  priorCapConsumed: number;                     // RealizedGains.qualifiedGain when year matches, else 0
  csgCarryIn: number;                           // deduction from N-1 under the selected regime of N-1
}
export interface YearTaxResult {
  year: number; rulesTaxYear: number; frozenAssumption: boolean; noRulesForYear: boolean;
  regime: CapitalGainsRegime;
  salaryBase: number; householdTaxableBase: number;
  ir: number; ps: number; activityLevies: number; cehr: number;
  referenceIncome: number;                      // RFR (H17)
  totalTax: number; proceeds: number; netProceeds: number;
  acquisitionGain: number; capitalGainNet: number; capConsumed: number; unusedLoss: number;
  csgDeductibleCarry: number;                   // generated in N, applied in N+1 (H16, S6, §3.2)
}
export interface YearPlanResult {
  year: number; selected: CapitalGainsRegime; byRegime: Record<CapitalGainsRegime, YearTaxResult>;
  pendingCsgCarry: number;                      // only on the last year: generated, not applied in the horizon
}
```
`csgDeductibleCarry` is generated from the qualified fraction under both regimes (S6), and from the capital gain only under BAREME.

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
- Success returns the typed object; no partial result.

### 5.2 `validateSimulationInput(input, rules): void` — throws on first violation, message names the lot/sale id
- Lot ids unique; each sale `lotId` exists.
- `shares` integer > 0; `soldShares` integer, 0 <= soldShares <= shares.
- Sale `shares` integer > 0; cumulative sale shares per lot <= shares - soldShares (saleDate order).
- `saleDate >= lot.availableFromDate`; all dates valid ISO.
- Prices (purchase, MV, vest, sale, current) finite and >= 0.
- `householdParts >= baseParts[filingStatus]` and a multiple of `partStep` (#7).
- `annualGrossIncome` finite >= 0.
- ESPP: if any lot has `kind = ESPP` and `discountTaxedViaPayroll = true`, then `esppExcludedFromGrossIncome` must be `true` (#5, anti double count).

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
  - Note: the revision figure 44,796.53 does not reproduce from the stated components (see flag F2, end of doc).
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
  - 2027 (taxYear 2026 rules, frozen true): capital (150 − 100)×1,000 = 50,000, PFU: ir 6,400.00 + ps 9,300.00 =
    **15,700.00**; RFR 110,000 → cehr 0. Sum **58,936.53**.
- **T5 ESPP, discountTaxedViaPayroll true.** 500 sh, purchase 80, MV 100 (2026); sale 120 (2027).
  - Discount (100 − 80)×500 = 10,000 in esppPayroll; salaryBase = 54,000 + 10,000 = 64,000 (undeducted, S7).
    ir = IR(64,000) − IR(54,000) = 12,303.99 − 9,303.99 = **3,000.00**; activity 0; RFR 70,000 → cehr 0.
  - 2027: capital (120 − 100)×500 = 10,000 → PFU **3,140.00** (ir 1,280.00 + ps 1,860.00).
  - Total **6,140.00**. Requires `esppExcludedFromGrossIncome = true` (§5.2).
- **T6 ESPP, discountTaxedViaPayroll false.** Same lot. 2026: ir 3,000.00 + activity 10,000×0.097 = **3,970.00**;
  2027 **3,140.00**. Total **7,110.00** (delta 970.00, H7).
- **T7 moins-value, default realizedCap.** RSU qualified, 1,000 sh, vest 100, sale 80, 2026.
  base min(100,000; 80,000) = 80,000 → taxable 40,000; householdTaxableBase = 54,000 + 40,000 = 94,000.
  - ir = IR(94,000) − IR(54,000) = 22,340.52 − 9,303.99 = **13,036.53**; ps = 80,000×0.186 = **14,880.00**.
  - Capital on the lot = (80 − 80)×1,000 = 0; **unusedLoss 0** (B1).
  - RFR 140,000 → cehr 0. **totalTax 27,916.53**; net 80,000 − 27,916.53 = **52,083.47**.
  - csgDeductibleCarry = 0.068×40,000 = **2,720.00**.
- **T8 barème vs PFU, same year.** ESPP 1,000 sh, purchase 100 = MV 100, sale 150, 2026; capitalGainNet 50,000.
  - PFU: ir 6,400.00 + ps 9,300.00 = **15,700.00**; carry 0 (no qualified part, no BAREME capital).
  - BAREME: householdTaxableBase = 54,000 + 50,000 (no CSG deduction in N, H16) = 104,000;
    ir = IR(104,000) − IR(54,000) = 26,440.52 − 9,303.99 = **17,136.53**; ps 9,300.00 → **26,436.53**.
    carry = 0.068×50,000 = **3,400.00** (applied in 2027, §T13).
  - Delta BAREME − PFU in 2026 = **10,736.53** (the 2027 benefit is in T13).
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
- **T12 mixed, two strategies.** RSU qualified 1,000 sh, vest 100, sale 80 (2026); plus ESPP capital 50,000 (purchase 100 = MV 100, sale 150, 1,000 sh); single, 60,000, PFU.
  - `realizedCap`: base 80,000 → taxable 40,000; householdTaxableBase 94,000 → ir = 13,036.53 + PFU 0.128×50,000 (6,400.00) = **19,436.53**;
    ps = 80,000×0.186 (14,880.00) + 50,000×0.186 (9,300.00) = **24,180.00**. RFR 190,000 → cehr 0.
    **totalTax 43,616.53**; proceeds 80,000 + 150,000 = 230,000 → net **186,383.47**; carry = 0.068×40,000 = **2,720.00**.
  - `vestBasis`: base 100,000 → taxable 50,000; householdTaxableBase 104,000 → ir 17,136.53;
    capitalGainNet (80 − 100)×1,000 + 50,000 = 30,000 → PFU: ir +0.128×30,000 (3,840.00), ps +0.186×30,000 (5,580.00).
    ir = **20,976.53**; ps = 100,000×0.186 (18,600.00) + 5,580.00 = **24,180.00**; **totalTax 45,156.53**;
    net 230,000 − 45,156.53 = **184,843.47**; carry = 0.068×50,000 = **3,400.00**; unusedLoss 0 (netted).
  - Check: realizedCap acquisition-side 27,916.53 + capital 15,700.00 = 43,616.53; vestBasis acquisition 35,736.53 + capital 9,420.00 = 45,156.53.
- **T13 multi-year CSG deduction (N+1).** Same lot as T8, then 2027 with grossOther 60,000, no events, taxYear 2026 rules (frozen).
  - BAREME run: 2026 totalTax 26,436.53, carry 3,400.00. 2027: salaryBase 54,000; householdTaxableBase = 54,000 − 3,400 = 50,600;
    ir = IR(50,600) − IR(54,000) = 8,283.99 − 9,303.99 = **−1,020.00** (= 3,400 × 0.30, the deduction at the 30 % marginal rate);
    total 2027 **−1,020.00**. Horizon total **25,416.53**.
  - PFU run: 2026 totalTax 15,700.00, carry 0; 2027 total 0. Horizon total **15,700.00**.
  - Difference over the horizon **9,716.53**. The deduction is never applied in 2026 (no 2026 reduction in T8).
  - Note: a negative year total means a benefit attributable to the N-1 choice (H16).

Module 3 closed form `P* = ((V_A+K)/n − τV)/(1−τ)`: Phase 3 (S1), not in these tests.

## 7. Risks, blast radius, rollback

- Blast radius: new files plus the tsconfig flag; no existing caller affected.
- Risk: placeholder scale (H13). Mitigation: pending hypothesis, UI badge and sheet line; swap = JSON edit.
- Risk: H14 understates family tax (T10). Mitigation: shown on UI and sheet; the legal cap is Phase 3+.
- Risk: H7/H16/H17/H18 scope (ESPP, salary CSG rate, RFR simplification). Mitigation: each is a JSON flag or
  pending hypothesis, visible in the sheet.
- Risk: CGP overrides break law consistency. Mitigation: `parseTaxRules` re-runs on every override set; strict keys.
- Rollback: delete new files in `src/config`, `src/types`, `src/engine`, tests, and the tsconfig flag.

## 8. Hypotheses [BOFiP] (first-class in JSON, status pending)

- H1 Qualified gain allowance 50 % applies to income tax only (S8).
- H2 Over-cap fraction: salary; CSG/CRDS 9.7 % + employee contribution 10 %.
- H3 Non-qualified vest gain: CSG/CRDS 9.7 %, no employee contribution.
- H4 Deductible CSG scope = qualified fraction (both regimes) and capital gain under BAREME; not under PFU (S6).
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
- H17 RFR simplified: gross items (flat professional deduction and CSG deduction not applied), capital gains included under both regimes; CDHR outside the model.
- H18 Flat professional deduction 10 % on annualGrossIncome, non-qualified and over-cap; ESPP excluded; the statutory cap is not modelled.
- H19 Amounts rounded to the centime at output (half away from zero); legal rounding of income tax to the euro not modelled.

Flags: F1 closed by S6. F2/F3 closed — arbitrated by deep re-validation (2026-11-28): rev 2.4 values correct (T1 51 436.53; T8 BARÈME total 26 436.53); deep's earlier figures were miscomputed/stale.
