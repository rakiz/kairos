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
