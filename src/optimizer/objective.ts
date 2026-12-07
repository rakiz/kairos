// W_r and the report figures of one candidate (optimizer design §3.1, §3.5, §7.3).
// Every euro of tax and proceeds comes from simulatePlan; this module does no tax math (§6.4).

import { simulatePlan } from "../engine/simulate";
import { priceFactor, sessionYear } from "../runway/params";
import { addDays } from "../runway/dates";
import { engineSales } from "../runway/project";
import type { EngineLot, RunwayParams } from "../runway/types";
import type { ClientContext } from "../types/domain";
import type { SaleEvent, YearPlanResult } from "../types/api";
import type { CandidateEvaluation, CandidateEvaluationInput } from "./types";

const EPS = 1e-9;

// RS: the engine rows of the plan ∩ [start, E+2], invariant (i) of §3.1. Rows are filtered, not rescaled:
// each row is engine-computed per candidate and comparable as-is (OPT-15).
export function rowSet(plan: readonly YearPlanResult[], start: number, E: number): YearPlanResult[] {
  return plan.filter((row) => row.year >= start && row.year <= E + 2);
}

// W_r (§3.1): Σ N_y·(1+r)^(E−y). N_y = proceeds − totalTax, engine values. Called on raw nets so the
// arithmetic is checkable without the engine (OPT-1).
export function wMetric(rows: readonly { year: number; net: number }[], r: number, E: number): number {
  let sum = 0;
  for (const row of rows) sum += row.net * (1 + r) ** (E - row.year);
  return sum;
}

// Exported for the cross-scoring re-weight (§5.5): the profiles re-discount the same rows under their
// own r without a fresh simulatePlan call.
export const netOf = (row: YearPlanResult): { year: number; net: number } => ({
  year: row.year,
  net: row.result.proceeds - row.result.totalTax,
});

// Shares sold in the horizon (plan tranches only, never the scoring sales) — the conversion numerator.
const soldInHorizon = (tranches: readonly { shares: number }[]): number =>
  tranches.reduce((sum, tranche) => sum + tranche.shares, 0);

// U (§3.5): shares with availableFromDate ≤ 31 December E at the session day — fixed per run, not candidate-dependent.
export function sellableUniverse(lots: readonly EngineLot[], E: number): number {
  const yearEnd = `${E}-12-31`;
  return lots
    .filter((entry) => entry.lot.availableFromDate <= yearEnd)
    .reduce((sum, entry) => sum + entry.lot.shares - entry.lot.soldShares, 0);
}

// Held shares per lot after the candidate's own sales (ledger arithmetic on the tranches, RW-17 style).
function heldAfterTranches(
  lots: readonly EngineLot[],
  tranches: readonly { lotId: string; shares: number }[],
): Map<string, number> {
  const held = new Map<string, number>();
  for (const entry of lots) held.set(entry.lot.id, entry.lot.shares - entry.lot.soldShares);
  for (const tranche of tranches) {
    const current = held.get(tranche.lotId);
    if (current !== undefined) held.set(tranche.lotId, current - tranche.shares);
  }
  return held;
}

// The terminal-liquidation scoring events (§3.1): every lot sellable by 31 December E with a residual sells
// it on 1 January E+1 at the E+1 price. Not a plan tranche: excluded from the ledgers and the guardrails by
// construction. Dust (≤ 1e-9 sh) is not sold.
function scoringSalesOf(
  lots: readonly EngineLot[],
  tranches: readonly { lotId: string; shares: number }[],
  params: RunwayParams,
  ctx: ClientContext,
  E: number,
): SaleEvent[] {
  const yearEnd = `${E}-12-31`;
  const held = heldAfterTranches(lots, tranches);
  const events: SaleEvent[] = [];
  for (const entry of lots) {
    const shares = held.get(entry.lot.id) ?? 0;
    if (shares <= EPS || entry.lot.availableFromDate > yearEnd) continue;
    events.push({
      lotId: entry.lot.id,
      saleDate: `${E + 1}-01-01`,
      shares,
      salePricePerShare: entry.lot.currentPricePerShare * priceFactor(params, ctx, E + 1),
    });
  }
  return events;
}

// The first calendar day strictly after the anniversary computed by the holdingExceeds rule (§7.3):
// target year = year(sellable) + years; a 29 February sellable date maps to 28 February in a non-leap target.
export function firstDayAfter(sellableIso: string, years: number): string {
  const [yearText, monthText, dayText] = sellableIso.split("-");
  const month = Number(monthText);
  const targetYear = Number(yearText) + Math.floor(years);
  let day = Number(dayText);
  if (month === 2 && day === 29 && new Date(Date.UTC(targetYear, 1, 29)).getUTCMonth() !== 1) {
    day = 28;
  }
  const anniversary = `${String(targetYear).padStart(4, "0")}-${monthText}-${String(day).padStart(2, "0")}`;
  return addDays(anniversary, 1);
}

interface Residuals {
  residualShares: number;
  residualValueAtE: number;
  residualSellableValueAtE: number;
  unsellableShares: number;
}

// The residual at E (§3.5): every held share, valued gross on the price path at E; the sellable-by-E part
// is also kept apart for the grossResidual valuation of W (Q-H ii).
// Exported for the Q-H(ii) grossResidual re-weight (§5.5): the sellable-by-E residual at the E price,
// computed from the same ledger arithmetic as the objective's own evaluation.
export function residualsOf(
  lots: readonly EngineLot[],
  tranches: readonly { lotId: string; shares: number }[],
  params: RunwayParams,
  ctx: ClientContext,
  E: number,
): Residuals {
  const yearEnd = `${E}-12-31`;
  const held = heldAfterTranches(lots, tranches);
  let residualShares = 0;
  let residualValueAtE = 0;
  let residualSellableValueAtE = 0;
  let unsellableShares = 0;
  for (const entry of lots) {
    const shares = held.get(entry.lot.id) ?? 0;
    if (shares <= EPS) continue;
    const gross = shares * entry.lot.currentPricePerShare * priceFactor(params, ctx, E);
    residualShares += shares;
    residualValueAtE += gross;
    if (entry.lot.availableFromDate <= yearEnd) residualSellableValueAtE += gross;
    else unsellableShares += shares;
  }
  return { residualShares, residualValueAtE, residualSellableValueAtE, unsellableShares };
}

// C_r (D-7): the plan cash discounted to E, rows ≤ E only.
const cashToEOf = (rows: readonly YearPlanResult[], r: number, E: number): number =>
  wMetric(rows.filter((row) => row.year <= E).map(netOf), r, E);

// Scores one candidate (§6.4): one simulatePlan call on the candidate's sales plus, under netLiquidation,
// the terminal-liquidation scoring sales; the RS window applied to the engine rows; the report figures.
export function evaluateCandidate(input: CandidateEvaluationInput): CandidateEvaluation {
  const { lots, params, ctx, resolve, candidate, r, terminalValuation } = input;
  const start = sessionYear(params);
  const E = start + params.horizonYears - 1;
  const tranches = candidate.tranches;
  const scoringSales =
    terminalValuation === "netLiquidation"
      ? scoringSalesOf(lots, tranches, params, ctx, E)
      : [];
  const plan = simulatePlan(
    {
      lots: lots.map((entry) => entry.lot),
      sales: [...engineSales(tranches, lots, params, ctx), ...scoringSales],
      context: ctx,
      horizonStartYear: start,
    },
    resolve,
  );
  const rows = rowSet(plan, start, E);
  const residuals = residualsOf(lots, tranches, params, ctx, E);
  const cashToE = cashToEOf(rows, r, E);
  const wNet = wMetric(rows.map(netOf), r, E);
  const w = terminalValuation === "grossResidual" ? wNet + residuals.residualSellableValueAtE : wNet;
  const universe = sellableUniverse(lots, E);
  const conversion = universe > 0 ? soldInHorizon(tranches) / universe : 0;
  const denominator = residuals.residualValueAtE + cashToE;
  return {
    rows,
    w,
    cashToE,
    conversion,
    residualShares: residuals.residualShares,
    residualValueAtE: residuals.residualValueAtE,
    deconcentration: denominator === 0 ? 0 : residuals.residualValueAtE / denominator,
    unsellableShares: residuals.unsellableShares,
    scoringSales,
  };
}
