import { capitalGainOnSale } from "../engine/gains";
import { cessionRegimeOf, holdingExceeds, netCessionLoss, performanceBudgetLeft } from "../engine/cession";
import type { RulesResolver, SaleEvent, SimulationInput } from "../types/api";
import type { Lot } from "../types/domain";
import type { D19YearDisplay } from "./types";

// Per-year sums of one year's sales before loss netting (runway design §3.7).
interface YearSums {
  salary: number;
  pfu: number;
  loss: number;
  budgetUsed: number;
  exceptionTranches: number;
  anyH20: boolean;
  flagged: boolean;
}

function lotOf(input: SimulationInput, lotId: string): Lot {
  const lot = input.lots.find((candidate) => candidate.id === lotId);
  if (lot === undefined) throw new Error(`sale references unknown lot "${lotId}"`);
  return lot;
}

function compareSaleDate(a: SaleEvent, b: SaleEvent): number {
  if (a.saleDate < b.saleDate) return -1;
  return a.saleDate > b.saleDate ? 1 : 0;
}

// The lot-level D19 exception: lossRiskAbsent AND held strictly more than riskLossHoldingYears (H22).
function exceptionOn(lot: Lot, sale: SaleEvent, years: number): boolean {
  return lot.lossRiskAbsent === true && holdingExceeds(lot.availableFromDate, sale.saleDate, years);
}

// Basis of the D19 budget: "h20" when the lot carries no explicit financialPerformance (H20 fallback).
function usesH20(lot: Lot): boolean {
  return lot.financialPerformance === undefined || lot.financialPerformance === null;
}

// Adds one sale of the year to the sums (the loop body mirrors routeCessions, cession.ts:76).
function addSale(sums: YearSums, lot: Lot, sale: SaleEvent, split: ReturnType<typeof cessionRegimeOf>, years: number): void {
  sums.salary += split.salaryGain;
  sums.pfu += split.pfuGain;
  sums.loss += split.lossAmount;
  sums.budgetUsed += split.budgetUsed;
  if (exceptionOn(lot, sale, years)) sums.exceptionTranches += 1;
  if (usesH20(lot)) sums.anyH20 = true;
  if (lot.lossRiskAbsent === true) sums.flagged = true;
}

// D19 display of one year. Budget consumption runs over ALL sales in saleDate order (H26), so the year's
// figures depend on the earlier years' sales, as in the engine. Salary and PFU are netted as simulate.ts:82.
export function d19YearDisplay(input: SimulationInput, year: number, resolve: RulesResolver): D19YearDisplay {
  const sums: YearSums = { salary: 0, pfu: 0, loss: 0, budgetUsed: 0, exceptionTranches: 0, anyH20: false, flagged: false };
  const consumed = new Map<string, number>();
  for (const sale of [...input.sales].sort(compareSaleDate)) {
    const lot = lotOf(input, sale.lotId);
    const saleYear = Number(sale.saleDate.slice(0, 4));
    const rules = resolve(saleYear).rules;
    const gain = capitalGainOnSale(lot, sale.shares, sale.salePricePerShare, rules);
    const budgetLeft = performanceBudgetLeft(lot, consumed.get(lot.id) ?? 0, rules);
    const split = cessionRegimeOf(lot, sale, gain, budgetLeft, rules);
    consumed.set(lot.id, (consumed.get(lot.id) ?? 0) + split.budgetUsed);
    if (saleYear === year) addSale(sums, lot, sale, split, rules.cessionRegime.riskLossHoldingYears);
  }
  const net = netCessionLoss(sums.salary, sums.pfu, sums.loss);
  return {
    salaryGain: net.salaryGain,
    pfuGain: net.pfuGain,
    budgetUsed: sums.budgetUsed,
    exceptionTranches: sums.exceptionTranches,
    basis: sums.anyH20 ? "h20" : "acquisition",
    // The origin of the year's own sales (§3.7): a flagged lot sold this year is "true-saisi".
    lossRiskAbsent: sums.flagged ? "true-saisi" : "false-import",
  };
}
