import type { CessionSplit, RulesResolver, SaleEvent, SimulationInput, YearCession } from "../types/api";
import type { Lot } from "../types/domain";
import type { TaxRules } from "../types/rules";
import { capitalGainOnSale } from "./gains";

// Performance of a lot: explicit `financialPerformance`, else the acquisition gain on the whole lot (H20).
export function financialPerformanceOf(lot: Lot): number {
  if (lot.financialPerformance !== undefined && lot.financialPerformance !== null) {
    return lot.financialPerformance;
  }
  if (lot.kind === "RSU") return lot.vestPricePerShare * lot.shares;
  return (lot.marketValueAtPurchasePerShare - lot.purchasePricePerShare) * lot.shares;
}

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// True when the sale is strictly after the anniversary of availableFromDate + years (H22).
// 29 February anniversaries fall on 28 February in non-leap years. `years` is used as an integer.
export function holdingExceeds(availableFromDate: string, saleDate: string, years: number): boolean {
  const [yearText, monthText, dayText] = availableFromDate.split("-");
  const month = Number(monthText);
  const targetYear = Number(yearText) + Math.floor(years);
  const day = month === 2 && Number(dayText) === 29 && !isLeap(targetYear) ? 28 : Number(dayText);
  const anniversary = `${String(targetYear).padStart(4, "0")}-${monthText}-${String(day).padStart(2, "0")}`;
  return saleDate > anniversary;
}

// Budget left on a lot (H26, H29): multiple x performance x remaining share, minus the budget consumed
// before the horizon and in the horizon so far. Never negative.
export function performanceBudgetLeft(lot: Lot, consumedInHorizon: number, rules: TaxRules): number {
  const remainingShare = (lot.shares - lot.soldShares) / lot.shares;
  const total = rules.cessionRegime.performanceMultiple * financialPerformanceOf(lot) * remainingShare;
  return Math.max(0, total - (lot.performanceBudgetConsumed ?? 0) - consumedInHorizon);
}

// D19 split of one sale (S9, H21, H22, H25, H26). Legacy sales and losses are routed here too.
export function cessionRegimeOf(
  lot: Lot,
  sale: SaleEvent,
  cessionGain: number,
  budgetLeft: number,
  rules: TaxRules,
): CessionSplit {
  const none = { salaryGain: 0, pfuGain: 0, legacyGain: 0, lossAmount: 0, budgetUsed: 0 };
  if (Number(sale.saleDate.slice(0, 4)) < rules.cessionRegime.applicableFromYear) {
    return { ...none, legacyGain: cessionGain };
  }
  if (cessionGain < 0) return { ...none, lossAmount: -cessionGain };
  const exception =
    lot.lossRiskAbsent === true &&
    holdingExceeds(lot.availableFromDate, sale.saleDate, rules.cessionRegime.riskLossHoldingYears);
  if (exception) return { ...none, pfuGain: cessionGain };
  const pfuGain = Math.min(cessionGain, budgetLeft);
  return { ...none, salaryGain: cessionGain - pfuGain, pfuGain, budgetUsed: pfuGain };
}

// Year-level netting of D19 losses (H25): salary part first, then PFU part, residual to unusedLoss.
export function netCessionLoss(
  salarySum: number,
  pfuSum: number,
  lossSum: number,
): { salaryGain: number; pfuGain: number; unusedLoss: number } {
  const salaryGain = Math.max(0, salarySum - lossSum);
  const remaining = Math.max(0, lossSum - salarySum);
  return {
    salaryGain,
    pfuGain: Math.max(0, pfuSum - remaining),
    unusedLoss: Math.max(0, remaining - pfuSum),
  };
}

// Routes every sale of the input through D19, in saleDate order, so that the performance budget
// is consumed across years (H26). Returns the per-year sums before year-level netting.
export function routeCessions(input: SimulationInput, resolve: RulesResolver): Map<number, YearCession> {
  const sales = [...input.sales].sort((a, b) => (a.saleDate < b.saleDate ? -1 : a.saleDate > b.saleDate ? 1 : 0));
  const consumed = new Map<string, number>();
  const years = new Map<number, YearCession>();
  for (const sale of sales) {
    const lot = input.lots.find((candidate) => candidate.id === sale.lotId);
    if (lot === undefined) throw new Error(`sale references unknown lot "${sale.lotId}"`);
    const year = Number(sale.saleDate.slice(0, 4));
    const rules = resolve(year).rules;
    const gain = capitalGainOnSale(lot, sale.shares, sale.salePricePerShare, rules);
    const budgetLeft = performanceBudgetLeft(lot, consumed.get(lot.id) ?? 0, rules);
    const split = cessionRegimeOf(lot, sale, gain, budgetLeft, rules);
    consumed.set(lot.id, (consumed.get(lot.id) ?? 0) + split.budgetUsed);
    const entry = years.get(year) ?? { salaryGain: 0, pfuGain: 0, lossAmount: 0, legacyGains: [] };
    entry.salaryGain += split.salaryGain;
    entry.pfuGain += split.pfuGain;
    entry.lossAmount += split.lossAmount;
    // Zero for D19 sales: neutral in the same-year netting.
    entry.legacyGains.push(split.legacyGain);
    years.set(year, entry);
  }
  return years;
}
