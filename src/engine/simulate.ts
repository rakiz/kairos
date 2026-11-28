import type {
  RulesResolver,
  SimulationInput,
  YearFacts,
  YearPlanResult,
  YearTaxResult,
} from "../types/api";
import type { CapitalGainsRegime, ClientContext } from "../types/domain";
import type { TaxRules } from "../types/rules";
import { netSameYear } from "./gains";
import { validateSimulationInput } from "./validate";
import { allocateSales, computeYear, vestIncome, yearOf } from "./year";

const CENTIME_FIELDS = [
  "salaryBase", "householdTaxableBase", "ir", "ps", "activityLevies", "cehr", "referenceIncome",
  "totalTax", "proceeds", "netProceeds", "acquisitionGain", "capitalGainNet", "capConsumed",
  "unusedLoss", "csgDeductibleCarry", "csgCarryIn",
] as const;

// H19: half away from zero to the centime. The epsilon absorbs binary float error (x.xx5 cases).
export function roundCentime(value: number): number {
  return (Math.sign(value) * Math.round(Math.abs(value) * 100 + 1e-7)) / 100;
}

function roundResult(result: YearTaxResult): YearTaxResult {
  const out = { ...result };
  for (const key of CENTIME_FIELDS) out[key] = roundCentime(result[key]);
  return out;
}

// From the first event year to the year after the last one: the N+1 CSG deduction needs that year (H16).
function horizonOf(input: SimulationInput): { start: number; end: number } | null {
  const years = [
    ...input.lots.map((lot) => yearOf(lot.availableFromDate)),
    ...input.sales.map((sale) => yearOf(sale.saleDate)),
  ];
  if (years.length === 0) return null;
  const first = years.reduce((min, year) => Math.min(min, year));
  const last = years.reduce((max, year) => Math.max(max, year));
  return { start: first, end: last + 1 };
}

function selectedRegime(ctx: ClientContext, year: number, rules: TaxRules): CapitalGainsRegime {
  const override: CapitalGainsRegime | undefined = ctx.regimeByYear[year];
  return override ?? rules.capitalGains.regimeDefault;
}

function buildYearFacts(input: SimulationInput, year: number, rules: TaxRules, carryIn: number): YearFacts {
  const sales = allocateSales(input, year, rules);
  const vest = vestIncome(input.lots, year);
  const net = netSameYear(sales.capitalGains);
  const realized = input.context.realizedGains;
  return {
    year,
    grossOther: input.context.annualGrossIncome,
    nonQualifiedVest: vest.nonQualifiedVest,
    esppPayroll: vest.esppPayroll,
    esppUnpayrolled: vest.esppUnpayrolled,
    withinCapGross: sales.withinCapGross,
    withinCapTaxable: sales.withinCapTaxable,
    overCapGross: sales.overCapGross,
    capitalGainNet: net.net,
    unusedLoss: net.unusedLoss,
    proceeds: sales.proceeds,
    acquisitionGain: sales.acquisitionGain,
    capConsumed: sales.withinCapGross,
    priorCapConsumed: realized !== null && realized.year === year ? realized.qualifiedGain : 0,
    csgCarryIn: carryIn,
  };
}

// Multi-year plan (design §3). The CSG carry of year N follows the regime selected for N and feeds N+1.
export function simulatePlan(input: SimulationInput, resolveRules: RulesResolver): readonly YearPlanResult[] {
  const span = horizonOf(input);
  if (span === null) return [];
  validateSimulationInput(input, resolveRules(span.start).rules);
  const results: YearPlanResult[] = [];
  let carry = 0;
  for (let year = span.start; year <= span.end; year++) {
    const resolved = resolveRules(year);
    const facts = buildYearFacts(input, year, resolved.rules, carry);
    const byRegime = computeYear(facts, resolved, input.context);
    const selected = selectedRegime(input.context, year, resolved.rules);
    const generated = byRegime[selected].csgDeductibleCarry;
    carry = generated;
    results.push({
      year,
      selected,
      byRegime: { PFU: roundResult(byRegime.PFU), BAREME: roundResult(byRegime.BAREME) },
      pendingCsgCarry: year === span.end ? roundCentime(generated) : 0,
    });
  }
  return results;
}
