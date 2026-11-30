import type { ClientContext } from "../types/domain";
import type { TaxRules } from "../types/rules";
import { isIsoDate } from "../util/guards";
import type { RunwayParams } from "./types";

export const MAX_HORIZON_YEARS = 15;

const fail = (message: string): never => {
  throw new Error(`Invalid runway parameters: ${message}`);
};

// The session year is the first simulated year: the year of the session day.
export function sessionYear(params: RunwayParams): number {
  return Number(params.sessionDayIso.slice(0, 4));
}

// Boundary check of the session parameters (R5): throws on the first violation, naming the field.
export function checkRunwayParams(params: RunwayParams): void {
  if (!isIsoDate(params.sessionDayIso)) fail("sessionDayIso must be an ISO date");
  if (!Number.isInteger(params.horizonYears) || params.horizonYears < 1 || params.horizonYears > MAX_HORIZON_YEARS) {
    fail(`horizonYears must be an integer between 1 and ${MAX_HORIZON_YEARS}`);
  }
  if (!Number.isInteger(params.waitYears) || params.waitYears < 0 || params.waitYears > params.horizonYears - 1) {
    fail("waitYears must be an integer between 0 and horizonYears - 1");
  }
  if (!Number.isFinite(params.targetAnnualAcquisitionGain) || params.targetAnnualAcquisitionGain <= 0) {
    fail("targetAnnualAcquisitionGain must be finite and > 0");
  }
  const { annualGrantValueEur, referencePricePerShare } = params.refresh;
  if (!Number.isFinite(annualGrantValueEur) || annualGrantValueEur < 0) {
    fail("annualGrantValueEur must be finite and >= 0");
  }
  // The reference is only read when a refresh exists, so a zero-refresh session never depends on it.
  const refreshed = annualGrantValueEur > 0;
  if (refreshed && (!Number.isFinite(referencePricePerShare) || referencePricePerShare <= 0)) {
    fail("referencePricePerShare must be finite and > 0 when annualGrantValueEur > 0");
  }
}

// The target cap is a planning ceiling of the legal threshold (D3).
export function checkTargetAgainstRules(params: RunwayParams, rules: TaxRules): void {
  if (params.targetAnnualAcquisitionGain > rules.legalThreshold) {
    fail(`targetAnnualAcquisitionGain must be <= ${rules.legalThreshold}`);
  }
}

// Growth of the price path relative to the session year (H31): base x (1 + g)^(year - start), g a fraction.
export function priceFactor(params: RunwayParams, ctx: ClientContext, year: number): number {
  return (1 + ctx.expectedStockGrowthPct) ** (year - sessionYear(params));
}
