import { RULESETS } from "../config/rulesets";
import type { ClientContext } from "../types/domain";

// The only ruleset loaded in the UI (single tax year, Phase 1 composition root).
export const RULES = RULESETS[0];

// Empty dossier: reinvestment yields come from the rules file (D13, D15b), nothing typed here.
export function defaultClientContext(): ClientContext {
  return {
    filingStatus: "single",
    householdParts: 1,
    annualGrossIncome: 0,
    esppExcludedFromGrossIncome: false,
    realizedGains: [],
    otherInvestableAssets: 0,
    expectedStockGrowthPct: 0,
    yields: { ...RULES.yieldDefaults },
    capitalGainsOptionByYear: {},
  };
}
