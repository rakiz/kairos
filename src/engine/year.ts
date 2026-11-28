import type {
  ResolvedYearRules,
  SaleAllocation,
  SimulationInput,
  VestIncome,
  YearFacts,
  YearTaxResult,
} from "../types/api";
import type { CapitalGainsRegime, ClientContext, Lot } from "../types/domain";
import type { TaxRules } from "../types/rules";
import { capRemainingFor, nonQualifiedVestGain, esppDiscount, qualifiedBase, splitAgainstCap } from "./gains";
import { capitalLevies, activityLevies, cessionLevies, qualifiedLevies } from "./levies";
import { cehr, householdIncomeTax, salaryBase } from "./household";

export function yearOf(isoDate: string): number {
  return Number(isoDate.slice(0, 4));
}

// Income year of a lot's acquisition: vest for RSU, purchase for ESPP (Q2). Not availableFromDate.
export function acquisitionYear(lot: Lot): number {
  return yearOf(lot.kind === "RSU" ? lot.vestDate : lot.purchaseDate);
}

// Qualified sales of one year in date order; the cap is consumed in sale order within the year (D1).
export function allocateSales(input: SimulationInput, year: number, rules: TaxRules): SaleAllocation {
  const sales = input.sales
    .filter((sale) => yearOf(sale.saleDate) === year)
    .sort((a, b) => (a.saleDate < b.saleDate ? -1 : a.saleDate > b.saleDate ? 1 : 0));
  const out: SaleAllocation = {
    withinCapGross: 0,
    withinCapTaxable: 0,
    overCapGross: 0,
    acquisitionGain: 0,
    proceeds: 0,
  };
  let capRemaining = capRemainingFor(year, input.context, rules);
  for (const sale of sales) {
    const lot = input.lots.find((candidate) => candidate.id === sale.lotId);
    if (lot === undefined) throw new Error(`sale references unknown lot "${sale.lotId}"`);
    out.proceeds += sale.shares * sale.salePricePerShare;
    if (lot.kind !== "RSU" || !lot.isQualified) continue;
    const base = qualifiedBase(lot, sale.shares, sale.salePricePerShare, rules);
    const split = splitAgainstCap(base, capRemaining, rules.qualifiedPlan.allowanceRate);
    capRemaining -= split.withinCapGross;
    out.acquisitionGain += base;
    out.withinCapGross += split.withinCapGross;
    out.withinCapTaxable += split.withinCapTaxable;
    out.overCapGross += split.overCapGross;
  }
  return out;
}

// Acquisition-year salary income of the lots acquired in `year` (Q2). Covers the remaining shares
// only (D16). Pre-horizon acquisitions never reach a simulated year (H28).
export function vestIncome(lots: readonly Lot[], year: number): VestIncome {
  const out: VestIncome = { nonQualifiedVest: 0, esppPayroll: 0, esppUnpayrolled: 0 };
  for (const lot of lots) {
    if (acquisitionYear(lot) !== year) continue;
    const remaining = lot.shares - lot.soldShares;
    if (lot.kind === "RSU") {
      if (!lot.isQualified) out.nonQualifiedVest += nonQualifiedVestGain(lot, remaining);
      continue;
    }
    const discount = esppDiscount(lot, remaining);
    if (lot.discountTaxedViaPayroll) out.esppPayroll += discount;
    else out.esppUnpayrolled += discount;
  }
  return out;
}

// Attributable income tax: household IR on the taxable base minus the baseline (other income only),
// plus the flat tax on the PFU-eligible part under PFU (H12, H27).
function incomeTaxFor(
  facts: YearFacts,
  ctx: ClientContext,
  taxable: number,
  pfuEligibleGain: number,
  regime: CapitalGainsRegime,
  rules: TaxRules,
): number {
  const baseline = householdIncomeTax(
    salaryBase(facts.grossOther, 0, 0, 0, 0, rules),
    ctx.householdParts,
    ctx.filingStatus,
    rules,
  );
  const scaleIr = householdIncomeTax(taxable, ctx.householdParts, ctx.filingStatus, rules) - baseline;
  const flat = regime === "PFU" ? rules.flatTax.incomeTaxRate * pfuEligibleGain : 0;
  return scaleIr + flat;
}

// Tax of one year (design §3.2). Single result: the option applies to pfuEligibleGain only (B4, Q1).
// RULE-DEVIATION: design §3 vs §4.4 - computeYear takes ResolvedYearRules (TaxRules cannot carry frozenAssumption/noRulesForYear required by YearTaxResult)
export function computeYear(facts: YearFacts, resolved: ResolvedYearRules, ctx: ClientContext): YearTaxResult {
  const rules = resolved.rules;
  const regime = ctx.capitalGainsOptionByYear[facts.year] ?? rules.capitalGains.regimeDefault;
  const espp = facts.esppPayroll + facts.esppUnpayrolled;
  const pfuEligibleGain = facts.cessionPfuGain + facts.legacyCapitalGainNet;
  const scheduleGain = regime === "BAREME" ? pfuEligibleGain : 0;
  const salary = salaryBase(
    facts.grossOther,
    facts.nonQualifiedVest,
    facts.overCapGross,
    espp,
    facts.cessionSalaryGain,
    rules,
  );
  const taxable = salary + facts.withinCapTaxable + scheduleGain - facts.csgCarryIn;
  const ir = incomeTaxFor(facts, ctx, taxable, pfuEligibleGain, regime, rules);
  // PS base of the qualified fraction: gross (S8, default) or after allowance, read from the rules (H6).
  const qualifiedPsBase =
    rules.socialLevies.qualifiedBase === "gross" ? facts.withinCapGross : facts.withinCapTaxable;
  const ps = capitalLevies(pfuEligibleGain, rules) + qualifiedLevies(qualifiedPsBase, rules);
  const activity =
    activityLevies(facts.overCapGross, rules, "qualifiedOverCap") +
    activityLevies(facts.nonQualifiedVest + facts.esppUnpayrolled, rules, "nonQualified") +
    cessionLevies(facts.cessionSalaryGain, rules);
  // RFR simplified (H17): gross items; D19 salary and PFU parts and legacy gains included under both options.
  const referenceIncome =
    facts.grossOther +
    facts.nonQualifiedVest +
    espp +
    facts.withinCapGross +
    facts.overCapGross +
    facts.cessionSalaryGain +
    pfuEligibleGain;
  const cehrTax = cehr(referenceIncome, ctx.filingStatus, rules);
  const totalTax = ir + ps + activity + cehrTax;
  const deductionBase = facts.withinCapTaxable + facts.overCapGross + scheduleGain;
  const carry = rules.csgDeductible.timing === "nPlusOne" ? rules.csgDeductible.rate * deductionBase : 0;
  return {
    year: facts.year,
    rulesTaxYear: resolved.taxYear,
    frozenAssumption: resolved.frozenAssumption,
    noRulesForYear: resolved.noRulesForYear,
    regime,
    salaryBase: salary,
    householdTaxableBase: taxable,
    ir,
    ps,
    activityLevies: activity,
    cehr: cehrTax,
    referenceIncome,
    totalTax,
    proceeds: facts.proceeds,
    netProceeds: facts.proceeds - totalTax,
    acquisitionGain: facts.acquisitionGain,
    capConsumed: facts.capConsumed,
    unusedLoss: facts.unusedLoss,
    cessionSalaryGain: facts.cessionSalaryGain,
    cessionPfuGain: facts.cessionPfuGain,
    legacyCapitalGainNet: facts.legacyCapitalGainNet,
    csgDeductibleCarry: carry,
  };
}
