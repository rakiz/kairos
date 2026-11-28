export type FilingStatus = "single" | "couple";
export type CapitalGainsRegime = "PFU" | "BAREME";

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
  // ISO 4217. Informative: engine amounts are already in EUR (D11).
  currency: string;
  // Integer > 0.
  shares: number;
  // Integer, 0 <= soldShares <= shares. Sold before the simulation starts.
  soldShares: number;
  // RSU vestDate / ESPP purchaseDate, ISO yyyy-mm-dd.
  availableFromDate: string;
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
  // EUR.
  vestPricePerShare: number;
  currentPricePerShare: number;
}

export interface EsppLot extends LotCommon {
  kind: "ESPP";
  purchaseDate: string;
  // EUR.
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

// M7. Applies to its own year only; later years count 0 (H15).
export interface RealizedGains {
  year: number;
  qualifiedGain: number;
  capitalGains: number;
}

export interface ClientContext {
  filingStatus: FilingStatus;
  // >= baseParts[filingStatus], multiple of partStep (H14).
  householdParts: number;
  // EUR per year, gross non-RSU income, constant across years.
  annualGrossIncome: number;
  // Must be true when any payroll ESPP lot exists (validation §5.2).
  esppExcludedFromGrossIncome: boolean;
  realizedGains: RealizedGains | null;
  // EUR. Concentration input (Module 1), not used by the Phase 1 tax engine.
  otherInvestableAssets: number;
  // Annual expected growth of the stock price (projection of unvested lots, Phase 3).
  expectedStockGrowthPct: number;
  yields: Yields;
  // Absent year -> regimeDefault from the rules.
  regimeByYear: Readonly<Record<number, CapitalGainsRegime>>;
}
