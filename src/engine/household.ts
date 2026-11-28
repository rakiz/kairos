import type { Bracket, CehrBand, TaxRules } from "../types/rules";
import type { FilingStatus } from "../types/domain";

// Progressive tax on one part: each bracket taxes the slice of income between its lower and upper bound.
export function scaleTaxPerPart(incomePerPart: number, scale: readonly Bracket[]): number {
  let tax = 0;
  let lower = 0;
  for (const bracket of scale) {
    const upper = bracket.upTo ?? Infinity;
    if (incomePerPart > lower) tax += (Math.min(incomePerPart, upper) - lower) * bracket.rate;
    lower = upper;
  }
  return tax;
}

// H14: uniform division by parts, no half-part cap. `_filing` is the design §3 signature; the
// underscore keeps noUnusedParameters quiet until the Phase 2+ family rules read it.
export function householdIncomeTax(
  taxable: number,
  parts: number,
  _filing: FilingStatus,
  rules: TaxRules,
): number {
  return parts * scaleTaxPerPart(taxable / parts, rules.incomeTax.scalePerPart);
}

// Salary base after the flat professional deduction (S7). ESPP and the D19 cession salary part
// are added undeducted (H24).
export function salaryBase(
  grossOther: number,
  nonQualified: number,
  overCap: number,
  espp: number,
  cessionSalary: number,
  rules: TaxRules,
): number {
  const deductible = grossOther + nonQualified + overCap;
  return deductible * (1 - rules.incomeTax.flatProfessionalDeductionRate) + espp + cessionSalary;
}

// Marginal rate of the bracket that contains the given per-part income (TMI).
export function marginalRate(incomePerPart: number, scale: readonly Bracket[]): number {
  const hit = scale.find((bracket) => bracket.upTo === null || incomePerPart <= bracket.upTo);
  return (hit ?? scale[scale.length - 1]).rate;
}

// Marginal CEHR on the reference income (RFR). Each band taxes the slice between its `from` and the next band's `from`.
export function cehr(referenceIncome: number, filing: FilingStatus, rules: TaxRules): number {
  const bands: readonly CehrBand[] = filing === "single" ? rules.cehr.single : rules.cehr.couple;
  return bands.reduce((total, band, index) => {
    const upper = bands[index + 1]?.from ?? Infinity;
    return total + band.rate * Math.max(0, Math.min(referenceIncome, upper) - band.from);
  }, 0);
}
