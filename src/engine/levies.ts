import type { TaxRules } from "../types/rules";

// Social levies on capital gains (PS). Rate comes from the rules, never from code.
export function capitalLevies(amount: number, rules: TaxRules): number {
  return amount * rules.socialLevies.capitalGainsRate;
}

// PS on the qualified fraction. The base (gross or after allowance) is chosen by the caller.
export function qualifiedLevies(amount: number, rules: TaxRules): number {
  return amount * rules.socialLevies.qualifiedFractionRate;
}

// D19 salary part (H24): CSG/CRDS plus employee contribution, rates from cessionRegime.salaryPart.
export function cessionLevies(amount: number, rules: TaxRules): number {
  const rates = rules.cessionRegime.salaryPart;
  return amount * (rates.csgCrdsRate + rates.employeeContributionRate);
}

// CSG/CRDS plus employee contribution on a salary-type amount.
export function activityLevies(
  amount: number,
  rules: TaxRules,
  kind: "qualifiedOverCap" | "nonQualified",
): number {
  const rates = rules.socialLevies.activity[kind];
  return amount * (rates.csgCrdsRate + rates.employeeContributionRate);
}
