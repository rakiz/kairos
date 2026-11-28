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
import {
  capitalGainOnSale,
  capRemainingFor,
  esppDiscount,
  nonQualifiedVestGain,
  qualifiedBase,
  splitAgainstCap,
} from "./gains";
import { capitalLevies, activityLevies, qualifiedLevies } from "./levies";
import { cehr, householdIncomeTax, salaryBase } from "./household";

export function yearOf(isoDate: string): number {
  return Number(isoDate.slice(0, 4));
}

function findLot(lots: readonly Lot[], id: string): Lot {
  const lot = lots.find((candidate) => candidate.id === id);
  if (lot === undefined) throw new Error(`sale references unknown lot "${id}"`);
  return lot;
}

// Sales of one year in date order; the cap is consumed in sale order within the year (D1).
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
    capitalGains: [],
  };
  let capRemaining = capRemainingFor(year, input.context, rules);
  for (const sale of sales) {
    const lot = findLot(input.lots, sale.lotId);
    out.proceeds += sale.shares * sale.salePricePerShare;
    out.capitalGains.push(capitalGainOnSale(lot, sale.shares, sale.salePricePerShare, rules));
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

// Vest-year salary income of the lots available in `year`. Covers the remaining shares only
// (D16): shares sold before the horizon were already taxed when they vested.
export function vestIncome(lots: readonly Lot[], year: number): VestIncome {
  const out: VestIncome = { nonQualifiedVest: 0, esppPayroll: 0, esppUnpayrolled: 0 };
  for (const lot of lots) {
    if (yearOf(lot.availableFromDate) !== year) continue;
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
// plus the flat tax on the capital gain under PFU (H12).
function incomeTaxFor(
  facts: YearFacts,
  ctx: ClientContext,
  taxable: number,
  regime: CapitalGainsRegime,
  rules: TaxRules,
): number {
  const baseline = householdIncomeTax(salaryBase(facts.grossOther, 0, 0, 0, rules), ctx.householdParts, ctx.filingStatus, rules);
  const scaleIr = householdIncomeTax(taxable, ctx.householdParts, ctx.filingStatus, rules) - baseline;
  const flat = regime === "PFU" ? rules.flatTax.incomeTaxRate * facts.capitalGainNet : 0;
  return scaleIr + flat;
}

function leviesFor(facts: YearFacts, rules: TaxRules): { ps: number; activity: number } {
  const qualifiedBaseAmount =
    rules.socialLevies.qualifiedBase === "gross" ? facts.withinCapGross : facts.withinCapTaxable;
  return {
    ps: capitalLevies(facts.capitalGainNet, rules) + qualifiedLevies(qualifiedBaseAmount, rules),
    activity:
      activityLevies(facts.overCapGross, rules, "qualifiedOverCap") +
      activityLevies(facts.nonQualifiedVest + facts.esppUnpayrolled, rules, "nonQualified"),
  };
}

// Tax of one year under one capital-gains regime (design §3.2).
function taxForRegime(
  facts: YearFacts,
  resolved: ResolvedYearRules,
  ctx: ClientContext,
  regime: CapitalGainsRegime,
): YearTaxResult {
  const rules = resolved.rules;
  const espp = facts.esppPayroll + facts.esppUnpayrolled;
  const salary = salaryBase(facts.grossOther, facts.nonQualifiedVest, facts.overCapGross, espp, rules);
  // Barème-only: a capital gain enters the household base only under BAREME (H4).
  const scheduleGain = regime === "BAREME" ? facts.capitalGainNet : 0;
  const taxable = salary + facts.withinCapTaxable + scheduleGain - facts.csgCarryIn;
  const ir = incomeTaxFor(facts, ctx, taxable, regime, rules);
  const { ps, activity } = leviesFor(facts, rules);
  // RFR simplified (H17): gross items, capital gains under both regimes.
  const referenceIncome =
    facts.grossOther + facts.nonQualifiedVest + espp + facts.withinCapGross + facts.overCapGross + facts.capitalGainNet;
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
    capitalGainNet: facts.capitalGainNet,
    capConsumed: facts.capConsumed,
    unusedLoss: facts.unusedLoss,
    csgDeductibleCarry: carry,
    csgCarryIn: facts.csgCarryIn,
  };
}

// Both regimes computed side by side (D4). Values are unrounded; rounding happens at output.
// RULE-DEVIATION: design §3 vs §4.4 - computeYear takes ResolvedYearRules (TaxRules cannot carry frozenAssumption/noRulesForYear required by YearTaxResult)
export function computeYear(
  facts: YearFacts,
  resolved: ResolvedYearRules,
  ctx: ClientContext,
): Record<CapitalGainsRegime, YearTaxResult> {
  return {
    PFU: taxForRegime(facts, resolved, ctx, "PFU"),
    BAREME: taxForRegime(facts, resolved, ctx, "BAREME"),
  };
}
