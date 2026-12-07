import { marginalRate } from "../engine/household";
import { validationError } from "../engine/portfolio";
import { roundCentime, simulatePlan } from "../engine/simulate";
import type { RulesResolver, SaleEvent, SimulationInput, YearPlanResult } from "../types/api";
import type { ClientContext, Lot } from "../types/domain";
import type { RefreshCadence, TaxRules } from "../types/rules";
import { buildSchedule } from "./schedule";
import { checkRunwayParams, checkTargetAgainstRules, priceFactor, sessionYear } from "./params";
import { refreshLots } from "./refresh";
import { d19YearDisplay } from "./d19";
import type {
  EngineLot,
  LedgerEntry,
  RunwayError,
  RunwayParams,
  SaleTranche,
  StrategyResult,
  StrategyYear,
  Strategy,
} from "./types";

const OVERSHOOT_EPS = 0.005;

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// FATAL checks first (R12, §7.2): the session parameters, the target against the legal threshold, then the EUR views.
export function fatalMessage(lots: readonly EngineLot[], params: RunwayParams, rules: TaxRules, ctx: ClientContext): string | null {
  try {
    checkRunwayParams(params);
    checkTargetAgainstRules(params, rules);
  } catch (error) {
    return messageOf(error);
  }
  return validationError(lots.map((entry) => entry.lot), ctx, rules);
}

function isQualifiedRsu(lot: Lot): boolean {
  return lot.kind === "RSU" && lot.isQualified;
}

// Engine sales of the calendar: the sale price is the lot's current price on the price path of the sale year (H31).
export function engineSales(tranches: readonly SaleTranche[], lots: readonly EngineLot[], params: RunwayParams, ctx: ClientContext): SaleEvent[] {
  return tranches.map((tranche) => {
    const hit = lots.find((entry) => entry.lot.id === tranche.lotId);
    if (hit === undefined) throw new Error(`no engine lot "${tranche.lotId}"`);
    return {
      lotId: tranche.lotId,
      saleDate: tranche.saleDate,
      shares: tranche.shares,
      salePricePerShare: hit.lot.currentPricePerShare * priceFactor(params, ctx, tranche.year),
    };
  });
}

// Shares of a qualified lot still held at the end of a year (LEDGER arithmetic, RW-17).
function heldAtYearEnd(lot: Lot, tranches: readonly SaleTranche[], year: number): number {
  const sold = tranches
    .filter((tranche) => tranche.lotId === lot.id && tranche.year <= year)
    .reduce((sum, tranche) => sum + tranche.shares, 0);
  return Math.max(0, lot.shares - lot.soldShares - sold);
}

// Stock metrics of one row: held qualified shares at year end, and their value on the price path if sellable (§3.6).
function stockOf(lots: readonly EngineLot[], tranches: readonly SaleTranche[], year: number, params: RunwayParams, ctx: ClientContext): { heldQualifiedEnd: number; blockedStock: number } {
  let heldQualifiedEnd = 0;
  let blockedStock = 0;
  const yearEnd = `${year}-12-31`;
  for (const { lot } of lots) {
    if (!isQualifiedRsu(lot)) continue;
    const held = heldAtYearEnd(lot, tranches, year);
    heldQualifiedEnd += held;
    if (lot.availableFromDate <= yearEnd) {
      blockedStock += held * lot.currentPricePerShare * priceFactor(params, ctx, year);
    }
  }
  return { heldQualifiedEnd, blockedStock: roundCentime(blockedStock) };
}

// A row of the horizon: computed when the engine has the year (inside the row set), else stock-only (R11).
function rowOf(
  year: number,
  plan: ReadonlyMap<number, YearPlanResult>,
  rowSetEnd: number,
  ctx: ClientContext,
  resolve: RulesResolver,
  stock: { heldQualifiedEnd: number; blockedStock: number },
  tranches: SaleTranche[],
  input: SimulationInput,
): StrategyYear {
  const base = { year, tranches, ...stock, frozenAssumption: resolve(year).frozenAssumption };
  const entry = plan.get(year);
  if (entry === undefined || year > rowSetEnd) {
    return { ...base, row: "stockOnly", acquisitionGain: null, capConsumed: null, overshoot: null, d19: null, householdTaxableBase: null, tmi: null, totalTax: null, ir: null, ps: null, activityLevies: null, cehr: null, netProceeds: null };
  }
  const { result } = entry;
  const rules = resolve(year).rules;
  return {
    ...base,
    frozenAssumption: result.frozenAssumption,
    row: "computed",
    acquisitionGain: result.acquisitionGain,
    capConsumed: result.capConsumed,
    overshoot: roundCentime(result.acquisitionGain - result.capConsumed),
    d19: d19YearDisplay(input, year, resolve),
    householdTaxableBase: result.householdTaxableBase,
    tmi: marginalRate(result.householdTaxableBase / ctx.householdParts, rules.incomeTax.scalePerPart),
    totalTax: result.totalTax,
    ir: result.ir,
    ps: result.ps,
    activityLevies: result.activityLevies,
    cehr: result.cehr,
    netProceeds: result.netProceeds,
  };
}

function residualOf(ledger: readonly LedgerEntry[]): number {
  return ledger.reduce((sum, entry) => sum + entry.remainingAtEnd, 0);
}

// Aggregates over the computed rows only (§3.4, §3.6).
function totalsOf(years: readonly StrategyYear[]): Pick<StrategyResult, "computedYears" | "blockedYears" | "overshootYears" | "maxTmi" | "totalTaxHorizon"> {
  const computed = years.filter((row) => row.row === "computed");
  const tmis = computed.map((row) => row.tmi ?? 0);
  return {
    computedYears: computed.length,
    blockedYears: computed.filter((row) => row.blockedStock > 0).length,
    overshootYears: computed.filter((row) => (row.overshoot ?? 0) > OVERSHOOT_EPS).length,
    maxTmi: tmis.length === 0 ? null : Math.max(...tmis),
    totalTaxHorizon: computed.reduce((sum, row) => sum + (row.totalTax ?? 0), 0),
  };
}

// Projects one strategy (runway design §3.4): the schedule on the LEDGER, the engine on copies with the
// tranches as sales, then the rows. The engine copies keep the original soldShares (RW-18).
export function projectStrategy(
  lots: readonly EngineLot[],
  params: RunwayParams,
  rules: TaxRules,
  ctx: ClientContext,
  strategy: Strategy,
  resolveRules: RulesResolver,
  cadence: RefreshCadence,
): StrategyResult | RunwayError {
  const fatal = fatalMessage(lots, params, rules, ctx);
  if (fatal !== null) return { error: fatal };
  const refresh = refreshLots(cadence, params, ctx);
  const all = [...lots, ...refresh.lots];
  const calendar = buildSchedule(all, params, rules, ctx, strategy);
  const input: SimulationInput = {
    lots: all.map((entry) => entry.lot),
    sales: engineSales(calendar.tranches, all, params, ctx),
    context: ctx,
    horizonStartYear: sessionYear(params),
  };
  let plan: readonly YearPlanResult[];
  try {
    plan = simulatePlan(input, resolveRules);
  } catch (error) {
    return { error: messageOf(error) };
  }
  return assemble(plan, { all, calendar, params, ctx, resolveRules, input, refresh, strategy });
}

interface Assembly {
  all: readonly EngineLot[];
  calendar: ReturnType<typeof buildSchedule>;
  params: RunwayParams;
  ctx: ClientContext;
  resolveRules: RulesResolver;
  input: SimulationInput;
  refresh: ReturnType<typeof refreshLots>;
  strategy: Strategy;
}

// Rows and aggregates from the engine plan. Row set = horizon ∩ engine span (R8).
function assemble(plan: readonly YearPlanResult[], a: Assembly): StrategyResult {
  const start = sessionYear(a.params);
  const horizonEnd = start + a.params.horizonYears - 1;
  const spanEnd = plan.length === 0 ? start - 1 : plan[plan.length - 1].year;
  const rowSetEnd = Math.min(horizonEnd, spanEnd);
  const planByYear = new Map(plan.map((entry) => [entry.year, entry]));
  const years: StrategyYear[] = [];
  for (let year = start; year <= horizonEnd; year++) {
    const stock = stockOf(a.all, a.calendar.tranches, year, a.params, a.ctx);
    const tranches = a.calendar.tranches.filter((tranche) => tranche.year === year);
    years.push(rowOf(year, planByYear, rowSetEnd, a.ctx, a.resolveRules, stock, tranches, a.input));
  }
  // The N+1 row holds no sale, so its tax is the CSG deduction of the row set's carry. Outside the row set it is
  // pending (R-f); the value is signed as the tax it moves (a negative number lowers the horizon's tax).
  const nPlusOne = planByYear.get(spanEnd);
  const pendingCsgCarry = spanEnd > rowSetEnd && nPlusOne !== undefined ? roundCentime(nPlusOne.result.totalTax) : 0;
  return {
    strategy: a.strategy,
    engineSpan: { start, end: spanEnd },
    rowSet: { from: start, to: rowSetEnd },
    years,
    modelledGrants: a.refresh.modelledGrants,
    unmodelledGrantsFrom: a.refresh.unmodelledGrantsFrom,
    ...totalsOf(years),
    residualHeldAtEnd: residualOf(a.calendar.ledger),
    pendingCsgCarry,
    ledger: a.calendar.ledger,
  };
}
