import type { ResolvedYearRules, SimulationInput, YearPlanResult, YearTaxResult } from "../types/api";
import type { ClientContext, EsppLot, RsuLot } from "../types/domain";
import { rulesForYear } from "../config/resolveRules";
import { RULESETS } from "../config/rulesets";

// Two decimals = one centime (H19); toBeCloseTo(x, CENTIME) passes within 0.005.
export const CENTIME = 2;

export const RULES = RULESETS[0];

export function resolve(year: number): ResolvedYearRules {
  return rulesForYear(RULESETS, year);
}

// Design §6 default: single, one part, grossOther 60 000 (salary base 54 000), PFU, placeholder scale.
export const CTX: ClientContext = {
  filingStatus: "single",
  householdParts: 1,
  annualGrossIncome: 60000,
  esppExcludedFromGrossIncome: false,
  realizedGains: [],
  otherInvestableAssets: 0,
  expectedStockGrowthPct: 0,
  yields: { ...RULES.yieldDefaults },
  capitalGainsOptionByYear: {},
};

export const RSU_BASE: RsuLot = {
  id: "rsu", label: "RSU", holder: "client", currency: "EUR", kind: "RSU", status: "vested",
  isQualified: true, shares: 1000, soldShares: 0, availableFromDate: "2026-03-01",
  grantDate: "2025-03-01", vestDate: "2026-03-01", ageDate: null, purchasePricePerShare: null,
  plannedSaleYear: null, vestPricePerShare: 100, currentPricePerShare: 150,
};

export const ESPP_BASE: EsppLot = {
  id: "espp", label: "ESPP", holder: "client", currency: "EUR", kind: "ESPP", shares: 500,
  soldShares: 0, availableFromDate: "2026-06-01", purchaseDate: "2026-06-01",
  purchasePricePerShare: 80, marketValueAtPurchasePerShare: 100, offeringStartFmv: null,
  discountTaxedViaPayroll: true, currentPricePerShare: 120,
};

// horizonStartYear defaults to 2026 (the year of the reference cases).
export function input(
  lots: SimulationInput["lots"],
  sales: SimulationInput["sales"],
  context: ClientContext = CTX,
  horizonStartYear = 2026,
): SimulationInput {
  return { lots, sales, context, horizonStartYear };
}

export function planYear(plan: readonly YearPlanResult[], year: number): YearPlanResult {
  const found = plan.find((entry) => entry.year === year);
  if (found === undefined) throw new Error(`no plan entry for ${year}`);
  return found;
}

// The single result of a year (Q1). Kept under the historical name used by the reference tests.
export function pfu(plan: readonly YearPlanResult[], year: number): YearTaxResult {
  return planYear(plan, year).result;
}
