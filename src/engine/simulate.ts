import type {
  RulesResolver,
  SimulationInput,
  YearCession,
  YearFacts,
  YearPlanResult,
  YearTaxResult,
} from "../types/api";
import type { TaxRules } from "../types/rules";
import { netSameYear } from "./gains";
import { netCessionLoss, routeCessions } from "./cession";
import { validateSimulationInput } from "./validate";
import { acquisitionYear, allocateSales, computeYear, vestIncome, yearOf } from "./year";

const CENTIME_FIELDS = [
  "salaryBase", "householdTaxableBase", "ir", "ps", "activityLevies", "cehr", "referenceIncome",
  "totalTax", "proceeds", "netProceeds", "acquisitionGain", "capConsumed", "unusedLoss",
  "cessionSalaryGain", "cessionPfuGain", "legacyCapitalGainNet", "csgDeductibleCarry",
] as const;

const NO_CESSION: YearCession = { salaryGain: 0, pfuGain: 0, lossAmount: 0, legacyGains: [] };

// H19: half away from zero to the centime. The epsilon absorbs binary float error (x.xx5 cases).
export function roundCentime(value: number): number {
  return (Math.sign(value) * Math.round(Math.abs(value) * 100 + 1e-7)) / 100;
}

function roundResult(result: YearTaxResult): YearTaxResult {
  const out = { ...result };
  for (const key of CENTIME_FIELDS) out[key] = roundCentime(result[key]);
  return out;
}

// From horizonStartYear to the year after the last event: the N+1 CSG deduction needs that year (H16).
function horizonOf(input: SimulationInput): { start: number; end: number } | null {
  if (input.lots.length === 0 && input.sales.length === 0) return null;
  const events = [
    ...input.lots.map(acquisitionYear),
    ...input.sales.map((sale) => yearOf(sale.saleDate)),
  ];
  const last = events.reduce((max, year) => Math.max(max, year), input.horizonStartYear);
  return { start: input.horizonStartYear, end: last + 1 };
}

// Year facts from the sales, vest income and the D19 year sums (netted here, H25, H21).
function buildYearFacts(
  input: SimulationInput,
  year: number,
  rules: TaxRules,
  cession: YearCession,
  carryIn: number,
): YearFacts {
  const sales = allocateSales(input, year, rules);
  const vest = vestIncome(input.lots, year);
  const loss = netCessionLoss(cession.salaryGain, cession.pfuGain, cession.lossAmount);
  const legacy = netSameYear(cession.legacyGains);
  return {
    year,
    grossOther: input.context.annualGrossIncome,
    nonQualifiedVest: vest.nonQualifiedVest,
    esppPayroll: vest.esppPayroll,
    esppUnpayrolled: vest.esppUnpayrolled,
    withinCapGross: sales.withinCapGross,
    withinCapTaxable: sales.withinCapTaxable,
    overCapGross: sales.overCapGross,
    cessionSalaryGain: loss.salaryGain,
    cessionPfuGain: loss.pfuGain,
    legacyCapitalGainNet: legacy.net,
    unusedLoss: loss.unusedLoss + legacy.unusedLoss,
    proceeds: sales.proceeds,
    acquisitionGain: sales.acquisitionGain,
    capConsumed: sales.withinCapGross,
    csgCarryIn: carryIn,
  };
}

// Multi-year plan (design §3). The CSG carry of year N feeds N+1 (H16, S6).
export function simulatePlan(input: SimulationInput, resolveRules: RulesResolver): readonly YearPlanResult[] {
  const span = horizonOf(input);
  if (span === null) return [];
  validateSimulationInput(input, resolveRules(span.start).rules);
  const cessions = routeCessions(input, resolveRules);
  const results: YearPlanResult[] = [];
  let carry = 0;
  for (let year = span.start; year <= span.end; year++) {
    const resolved = resolveRules(year);
    const facts = buildYearFacts(input, year, resolved.rules, cessions.get(year) ?? NO_CESSION, carry);
    const result = computeYear(facts, resolved, input.context);
    carry = result.csgDeductibleCarry;
    results.push({
      year,
      result: roundResult(result),
      pendingCsgCarry: year === span.end ? roundCentime(carry) : 0,
    });
  }
  return results;
}
