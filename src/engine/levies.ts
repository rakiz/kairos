import type { TaxRules } from "../types/rules";

// Social levies on capital gains (PS). Rate comes from the rules, never from code.
export function capitalLevies(amount: number, rules: TaxRules): number {
  return amount * rules.socialLevies.capitalGainsRate;
}

// PS on the qualified fraction. The base (gross or after allowance) is chosen by the caller.
export function qualifiedLevies(amount: number, rules: TaxRules): number {
  return amount * rules.socialLevies.qualifiedFractionRate;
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
