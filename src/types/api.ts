import type { CapitalGainsRegime, ClientContext, Lot } from "./domain";
import type { TaxRules } from "./rules";

export interface SaleEvent {
  lotId: string;
  // ISO yyyy-mm-dd; the year of this date selects the cap and tax year.
  saleDate: string;
  // Finite > 0; fractional allowed to 1e-6 (Q7).
  shares: number;
  // EUR.
  salePricePerShare: number;
}

export interface SimulationInput {
  lots: readonly Lot[];
  sales: readonly SaleEvent[];
  context: ClientContext;
  // First simulated year (B1/B3). Sales before it are rejected by validation.
  horizonStartYear: number;
}

export interface ResolvedYearRules {
  rules: TaxRules;
  taxYear: number;
  // True when the rules are not those of the requested year (printed on the sheet).
  frozenAssumption: boolean;
  // True when no ruleset exists at or before the year (the oldest-after fallback applies).
  noRulesForYear: boolean;
}

export type RulesResolver = (year: number) => ResolvedYearRules;

// Output of the qualified cap split for one sale (design §3.2).
export interface QualifiedSplit {
  withinCapGross: number;
  overCapGross: number;
  withinCapTaxable: number;
}

// Qualified sales of one year, before the D19 split (design §3.2).
export interface SaleAllocation {
  withinCapGross: number;
  withinCapTaxable: number;
  overCapGross: number;
  acquisitionGain: number;
  proceeds: number;
}

// Vest-year salary income of the lots acquired in one year (design §3.2, S7, H7).
export interface VestIncome {
  nonQualifiedVest: number;
  esppPayroll: number;
  esppUnpayrolled: number;
}

// D19 split of one sale (design §3.2). Exactly one of the amounts is non-zero per sale.
export interface CessionSplit {
  salaryGain: number;
  pfuGain: number;
  // Sale before applicableFromYear: any sign, taxed under the option (H21).
  legacyGain: number;
  // Loss (gain < 0) inside D19: positive magnitude, netted at year level (H25).
  lossAmount: number;
  // Budget consumed in the horizon by this sale (H26).
  budgetUsed: number;
}

// D19 amounts of one year, after the per-sale split and before the year-level netting.
export interface YearCession {
  salaryGain: number;
  pfuGain: number;
  lossAmount: number;
  legacyGains: number[];
}

// Aggregates only: input of computeYear.
export interface YearFacts {
  year: number;
  // ClientContext.annualGrossIncome.
  grossOther: number;
  // Salary; deduction-eligible; CSG/CRDS levy base.
  nonQualifiedVest: number;
  // Salary base, undeducted, no levy.
  esppPayroll: number;
  // Salary base, undeducted, CSG/CRDS levy base (H7).
  esppUnpayrolled: number;
  // Qualified, pre-allowance. PS base and RFR.
  withinCapGross: number;
  // Qualified, after allowance. IR base and deduction base.
  withinCapTaxable: number;
  // Salary; deduction-eligible; activity levy base.
  overCapGross: number;
  // D19 salary part after loss netting (H25): barème base, CSG/CRDS + 10 % (H24).
  cessionSalaryGain: number;
  // D19 PFU part after loss netting: PFU 31.4 %, never in the barème base unless the option is BAREME.
  cessionPfuGain: number;
  // Legacy sales (before applicableFromYear), netted in the year (H21).
  legacyCapitalGainNet: number;
  // Residual loss after D19 and legacy netting (H8, H25).
  unusedLoss: number;
  proceeds: number;
  // Sum of qualified bases, before the cap split.
  acquisitionGain: number;
  capConsumed: number;
  // CSG deduction generated in N-1 (H16).
  csgCarryIn: number;
}

// One result per year (Q1). Values unrounded inside the engine; simulate.ts rounds at output (H19).
export interface YearTaxResult {
  year: number;
  rulesTaxYear: number;
  frozenAssumption: boolean;
  noRulesForYear: boolean;
  // B4: option applied to pfuEligibleGain (default PFU).
  regime: CapitalGainsRegime;
  salaryBase: number;
  householdTaxableBase: number;
  ir: number;
  ps: number;
  activityLevies: number;
  cehr: number;
  // Reference income (RFR, H17).
  referenceIncome: number;
  totalTax: number;
  proceeds: number;
  netProceeds: number;
  acquisitionGain: number;
  capConsumed: number;
  unusedLoss: number;
  cessionSalaryGain: number;
  cessionPfuGain: number;
  legacyCapitalGainNet: number;
  // Generated in N, applied in N+1 (H16, S6).
  csgDeductibleCarry: number;
}

export interface YearPlanResult {
  year: number;
  result: YearTaxResult;
  // Last year only: carry generated but not applied within the horizon.
  pendingCsgCarry: number;
}
