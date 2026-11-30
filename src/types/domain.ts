export type FilingStatus = "single" | "couple";
export type CapitalGainsRegime = "PFU" | "BAREME";

// The fields the import fills with a default (design-import-completion-ux §3.1): the exhaustive set of the verdicts
// that default instead of blocking.
export type HypothesisField =
  | "isQualified"
  | "vestPricePerShare"
  | "capitalGains"
  | "residualSalePrice"
  | "availableFromDate"
  | "grantDate"
  | "discountTaxedViaPayroll";

// One default applied to the import: the subject it applies to, the field it fills, the kind of the value, whether a
// wrong value changes the tax treatment, and the notice the user reads (design-import-completion-ux §3.1).
export interface HypothesisEntry {
  // The counting unit (§3.3): a lot id ("<grant>:<vestDate>" or "ESPP:<purchaseDate>"), a grant number (isQualified),
  // a year ("2023"), or a sale key ("<lotId>|<saleDate>").
  subject: string;
  field: HypothesisField;
  // "hypothese": chosen by a default rule. "propose": the mapper's own proposal from the files.
  kind: "hypothese" | "propose";
  // True when a wrong value changes the simulation's tax treatment (§4).
  fiscal: boolean;
  // French notice (§5.3).
  notice: string;
}

// Inert in Phase 1 (D10); grouping and projection come in later phases.
export interface EsppPlan {
  contributionPct: number;
  periodMonths: number;
  discountPct: number;
  lookback: boolean;
}

interface LotCommon {
  id: string;
  label: string;
  // Informative in Phase 1 (M8); grouping by holder comes in Phase 2.
  holder: string;
  // ISO 4217. The stored amounts stay in this currency; the views that feed the engine are EUR, converted at
  // the rate of each date (D11, src/fx/convert.ts).
  currency: string;
  // Integer > 0.
  shares: number;
  // Integer, 0 <= soldShares <= shares. Sold before the simulation starts.
  soldShares: number;
  // Sellable date (vendiabilité), ISO yyyy-mm-dd. Not the income year: the vest-year income is keyed
  // on vestDate / purchaseDate (Q2, design-etrade-import §5.9).
  availableFromDate: string;
  // D19 (H20), EUR. null/absent -> acquisition gain of the lot (vest or discount x shares).
  financialPerformance?: number | null;
  // D19 (H29), EUR: PFU-taxed cession gain already consumed on this lot before the horizon; absent -> 0.
  performanceBudgetConsumed?: number;
  // D19 exception input (H22): absent -> false.
  lossRiskAbsent?: boolean;
  // The defaults applied to this lot at import (design-import-completion-ux §3.1, D2): the entries of its own fields,
  // of its sale keys and of its grant's qualification.
  hypotheses?: HypothesisEntry[];
}

export interface RsuLot extends LotCommon {
  kind: "RSU";
  // "unvested" is a projection input (Phase 3).
  status: "vested" | "unvested";
  // D1.
  isQualified: boolean;
  grantDate: string;
  vestDate: string;
  // Inert in Phase 1 (M6): selects allowanceRegimes.
  ageDate: string | null;
  // Inert in Phase 1 (M9): abondement.
  purchasePricePerShare: number | null;
  plannedSaleYear: number | null;
  // In the lot currency (LotCommon.currency), converted to EUR in the view (src/fx/convert.ts).
  vestPricePerShare: number;
  currentPricePerShare: number;
}

export interface EsppLot extends LotCommon {
  kind: "ESPP";
  purchaseDate: string;
  // In the lot currency (LotCommon.currency), converted to EUR in the view (src/fx/convert.ts).
  purchasePricePerShare: number;
  marketValueAtPurchasePerShare: number;
  // Inert in Phase 1 (M6).
  offeringStartFmv: number | null;
  // D10. When true, the discount goes through payroll and is not in the CSG/CRDS base.
  discountTaxedViaPayroll: boolean;
  currentPricePerShare: number;
}

// Discriminated on `kind`.
export type Lot = RsuLot | EsppLot;

// D13. Reinvestment yield profiles.
export interface Yields {
  securePct: number;
  mediumPct: number;
  riskyPct: number;
}

// One entry per past sale year (Q3). qualifiedGain applies to its own year only (H15);
// capitalGains is display context, never re-taxed (B3).
export interface RealizedGains {
  year: number;
  qualifiedGain: number;
  capitalGains: number;
  // The defaults applied to this year at import (design-import-completion-ux §3.1, D2).
  hypotheses?: HypothesisEntry[];
}

export interface ClientContext {
  filingStatus: FilingStatus;
  // >= baseParts[filingStatus], multiple of partStep (H14).
  householdParts: number;
  // EUR per year, gross non-RSU income, constant across years.
  annualGrossIncome: number;
  // Must be true when any payroll ESPP lot exists (validation §5.2).
  esppExcludedFromGrossIncome: boolean;
  realizedGains: RealizedGains[];
  // EUR. Concentration input (Module 1), not used by the Phase 1 tax engine.
  otherInvestableAssets: number;
  // Annual expected growth of the stock price (projection of unvested lots, Phase 3).
  expectedStockGrowthPct: number;
  yields: Yields;
  // B4: option for the PFU-eligible part (cessionPfuGain + legacyCapitalGainNet). Absent year -> regimeDefault (PFU).
  capitalGainsOptionByYear: Readonly<Record<number, CapitalGainsRegime>>;
}
