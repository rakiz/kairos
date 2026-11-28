import type { CapitalGainsRegime, ClientContext, Lot } from "./domain";
import type { TaxRules } from "./rules";

export interface SaleEvent {
  lotId: string;
  // ISO yyyy-mm-dd; the year of this date selects the cap and tax year.
  saleDate: string;
  shares: number;
  // EUR.
  salePricePerShare: number;
}

export interface SimulationInput {
  lots: readonly Lot[];
  sales: readonly SaleEvent[];
  context: ClientContext;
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

// Aggregated sale-side figures for one year, before netting (design §3.2).
export interface SaleAllocation {
  withinCapGross: number;
  withinCapTaxable: number;
  overCapGross: number;
  acquisitionGain: number;
  proceeds: number;
  // One entry per sale: capital gain or loss, before netting.
  capitalGains: number[];
}

// Vest-year income of the lots available in one year (design §3.2, S7, H7).
export interface VestIncome {
  nonQualifiedVest: number;
  esppPayroll: number;
  esppUnpayrolled: number;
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
  // Same-year netting result, >= 0.
  capitalGainNet: number;
  // vestBasis only (H8).
  unusedLoss: number;
  proceeds: number;
  // Sum of qualified bases, before the cap split.
  acquisitionGain: number;
  capConsumed: number;
  // RealizedGains.qualifiedGain when the year matches, else 0.
  priorCapConsumed: number;
  // CSG deduction generated in N-1 under the selected regime of N-1.
  csgCarryIn: number;
}

export interface YearTaxResult {
  year: number;
  rulesTaxYear: number;
  frozenAssumption: boolean;
  noRulesForYear: boolean;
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
  capitalGainNet: number;
  capConsumed: number;
  unusedLoss: number;
  // Generated in N, applied in N+1 (H16, S6).
  csgDeductibleCarry: number;
  // CSG deduction applied in this year, from N-1.
  csgCarryIn: number;
}

export interface YearPlanResult {
  year: number;
  selected: CapitalGainsRegime;
  byRegime: Record<CapitalGainsRegime, YearTaxResult>;
  // Last year only: carry generated but not applied within the horizon.
  pendingCsgCarry: number;
}
