import type { CapitalGainsRegime, FilingStatus } from "./domain";

export type LossTreatment = "realizedCap" | "vestBasis";
export type QualifiedBase = "gross" | "afterAllowance";
export type CsgTiming = "nPlusOne" | "none";
export type HypothesisStatus = "pending" | "validated";
export type FxRateBasis = "spotAtDate";

export interface Bracket {
  id: string;
  upTo: number | null;
  rate: number;
}

export interface CehrBand {
  id: string;
  from: number;
  rate: number;
}

export interface AllowanceRegime {
  id: string;
  ageDateFrom: string;
  ageDateTo: string | null;
  allowanceRate: number;
}

export interface StressScenario {
  id: string;
  priceChangePct: number;
}

export interface Hypothesis {
  id: string;
  claim: string;
  status: HypothesisStatus;
  source: string;
}

export interface ActivityRates {
  csgCrdsRate: number;
  employeeContributionRate: number;
}

export interface CessionRegime {
  // Integer. Sales dated in this year or later use D19; earlier sales are legacy (H21).
  applicableFromYear: number;
  // PFU fraction <= performanceMultiple x financialPerformance, per lot (H20, H26).
  performanceMultiple: number;
  // Exception (b): lossRiskAbsent AND held strictly more than this many years (H22).
  riskLossHoldingYears: number;
  // Salary part levies (H24): CSG/CRDS + employee contribution.
  salaryPart: ActivityRates;
}

// Runway refresh structure (runway design §8.3): one annual grant, a cliff, then quarterly tranches.
// Editorial parameters of the CGP's planning module, not tax law.
export interface RefreshCadence {
  // Grant date as "MM-DD"; the grant year is supplied by the caller.
  grantMonthDay: string;
  // Months from grant to the cliff vest.
  cliffMonths: number;
  // Share of the grant vesting at the cliff, in (0, 1).
  cliffFraction: number;
  // Number of quarterly tranches after the cliff.
  quarterlyTranches: number;
  // Months between two quarterly vests.
  quarterlyMonths: number;
  // Days from a vest to its first sellable day.
  sellableDays: number;
}

// Runway planning defaults (runway design §8.3). Editorial, not tax law.
export interface RunwayDefaults {
  horizonYears: number;
  waitYears: number;
  refreshCadence: RefreshCadence;
}

// Optimizer planning and solver defaults (optimizer design §8.1, DV-1). Editorial, not tax law.
export interface OptimizerDefaults {
  // Pace grid values p·target (euro room per year); strictly increasing, contains 1 (the legal-cap step).
  paceSteps: number[];
  maxPasses: number;
  maxEvaluationsPerSeed: number;
  avoidCehrDefault: boolean;
  // null = no TMI ceiling; a bracket rate in (0, 1) otherwise.
  tmiCeilingDefault: number | null;
  // null = no palier; a fraction in (0, 1] of the stock held at the start of the year (rolling basis).
  maxYearShareDefault: number | null;
  terminalValuationDefault: "netLiquidation" | "grossResidual";
}

// Mirror of tax-rules-2026.json (design §2). Structure only: schemaVersion
// does not track law changes (S5); a law change is a new taxYear file.
export interface TaxRules {
  schemaVersion: 1;
  taxYear: number;
  sources: string[];
  legalThreshold: number;
  qualifiedPlan: {
    allowanceRate: number;
    allowanceRegimes: AllowanceRegime[];
    lossTreatment: LossTreatment;
  };
  socialLevies: {
    capitalGainsRate: number;
    qualifiedFractionRate: number;
    qualifiedBase: QualifiedBase;
    activity: {
      qualifiedOverCap: ActivityRates;
      nonQualified: ActivityRates;
    };
  };
  flatTax: {
    incomeTaxRate: number;
  };
  capitalGains: {
    regimeDefault: CapitalGainsRegime;
  };
  // D19: employee-share cession gains (RSU/ESPP) are salary by default (S9).
  cessionRegime: CessionRegime;
  csgDeductible: {
    rate: number;
    timing: CsgTiming;
  };
  incomeTax: {
    scalePerPart: Bracket[];
    flatProfessionalDeductionRate: number;
    partStep: number;
    baseParts: Record<FilingStatus, number>;
  };
  cehr: {
    single: CehrBand[];
    couple: CehrBand[];
  };
  espp: {
    discountTaxedViaPayrollDefault: boolean;
  };
  yieldDefaults: {
    securePct: number;
    mediumPct: number;
    riskyPct: number;
  };
  // Editorial reading thresholds (UI sensitisation), not tax parameters.
  pedagogy: {
    concentrationAlertRatio: number;
  };
  stressScenarios: StressScenario[];
  fxRateBasis: FxRateBasis;
  hypotheses: Hypothesis[];
  // Optional (runway design §8.3): absent in the JSON means the built-in copy applies (runwayDefaultsOf).
  runwayDefaults?: RunwayDefaults;
  // Optional (optimizer design §8.1): absent in the JSON means the built-in copy applies (optimizerDefaultsOf).
  optimizerDefaults?: OptimizerDefaults;
}

// Whole-collection override (D15c). A patch array merges entries by id;
// `replaceAll` swaps the whole collection and may insert entries.
export type CollectionOverride<T> =
  | readonly (Partial<T> & { id: string })[]
  | { replaceAll: readonly T[] };

type OverrideOf<T> = T extends readonly { id: string }[]
  ? CollectionOverride<T[number]>
  : T extends readonly unknown[]
    ? T
    : T extends object
      ? { [K in keyof T]?: OverrideOf<T[K]> }
      : T;

// Recursive partial of TaxRules. Arrays of {id} objects take a CollectionOverride.
// schemaVersion and taxYear are typed here but rejected at runtime (TaxRulesError).
export type RuleOverrides = { [K in keyof TaxRules]?: OverrideOf<TaxRules[K]> };

// Generic recursive partial (arrays kept whole). Exported as the design §1 contract; RuleOverrides
// does not use it, because collections of {id} objects need CollectionOverride, not a whole-array partial.
export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends readonly unknown[]
    ? T[K]
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

export interface EffectiveRules {
  rules: TaxRules;
  // Dotted paths of the overridden leaves or collections.
  overriddenPaths: string[];
}
