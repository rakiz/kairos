import { qualifiedBase } from "../engine/gains";
import { acquisitionYear, yearOf } from "../engine/year";
import type { ClientContext, Lot, RsuLot } from "../types/domain";
import type { TaxRules } from "../types/rules";
import { isIsoDate } from "../util/guards";
import { addMonths } from "./dates";
import { heldOf, openLedger, recordSale } from "./ledger";
import { checkRunwayParams, checkTargetAgainstRules, priceFactor, sessionYear } from "./params";
import type {
  EngineLot,
  LedgerEntry,
  PlanVector,
  RunwayParams,
  SaleTranche,
  StrategyCalendar,
  Strategy,
} from "./types";

const EPS = 1e-9;
const DOSSIER_DECIMALS = 6;

// Room left for a year's qualified sales (H38): the target less the qualified gain already realised that year.
export function targetRoomFor(target: number, priorRealizedQualifiedGain: number): number {
  if (!Number.isFinite(target) || !Number.isFinite(priorRealizedQualifiedGain)) {
    throw new Error("targetRoomFor needs finite inputs");
  }
  return Math.max(0, target - priorRealizedQualifiedGain);
}

interface Spec {
  params: RunwayParams;
  rules: TaxRules;
  ctx: ClientContext;
  strategy: Strategy;
  start: number;
  end: number;
  plan: PlanVector | null;
}

// Qualified RSU is the only kind the cap and the wait apply to (H30, H36a, H36b).
function isQualifiedRsu(lot: Lot): lot is RsuLot {
  return lot.kind === "RSU" && lot.isQualified;
}

// Earliest date a tranche may sell. Per-type lots sell from their sellable date; qualified tranches wait
// per tranche (R14): sellable + waitYears, or the sellable date itself under the regular strategy.
function anchorOf(lot: Lot, spec: Spec): string {
  // Plan mode: the anchor is the lot's own sellable date for every lot; the B1/B2 wait is a strategy choice.
  if (spec.plan !== null) return lot.availableFromDate;
  if (!isQualifiedRsu(lot) || spec.strategy === "regular") return lot.availableFromDate;
  return addMonths(lot.availableFromDate, 12 * spec.params.waitYears);
}

// A sale never precedes its year's floor: the session day in the session year, else 1 January (H34).
export function saleDateIn(anchor: string, year: number, params: RunwayParams): string {
  const floor = year === sessionYear(params) ? params.sessionDayIso : `${year}-01-01`;
  return anchor > floor ? anchor : floor;
}

// Plan mode boundary contract (R5): one entry per per-type lot, a legal ISO date at or after the lot's
// sellable date; every pace is finite and non-negative; a "palier" step needs maxYearShare in (0, 1].
function checkPlan(plan: PlanVector, lots: readonly EngineLot[]): void {
  for (const [year, pace] of plan.paceByYear) {
    if (!Number.isInteger(year)) throw new Error(`plan mode: paceByYear key ${String(year)} is not a year`);
    if (typeof pace === "number") {
      if (!Number.isFinite(pace) || pace < 0) {
        throw new Error(`plan mode: pace for ${year} must be finite and >= 0`);
      }
      continue;
    }
    if (pace !== "all" && pace !== "palier") {
      throw new Error(`plan mode: pace for ${year} must be a number, "all" or "palier"`);
    }
    if (pace === "palier") {
      const share = plan.maxYearShare;
      if (share === null || !Number.isFinite(share) || share <= 0 || share > 1) {
        throw new Error('plan mode: a "palier" pace requires maxYearShare in (0, 1]');
      }
    }
  }
  for (const entry of lots) {
    if (isQualifiedRsu(entry.lot)) continue;
    const date = plan.perTypeSaleDate.get(entry.lot.id);
    if (date === undefined) {
      throw new Error(`plan mode: no perTypeSaleDate entry for lot "${entry.lot.id}"`);
    }
    if (date !== null && !isIsoDate(date)) {
      throw new Error(`plan mode: perTypeSaleDate of lot "${entry.lot.id}" is not an ISO date`);
    }
    if (date !== null && date < entry.lot.availableFromDate) {
      throw new Error(`plan mode: perTypeSaleDate of lot "${entry.lot.id}" precedes its sellable date`);
    }
  }
}

// The mapped per-type date, or null when the lot is never sold in the horizon. Presence is checked by checkPlan.
function planPerTypeDate(entry: EngineLot, spec: Spec): string | null {
  const date = spec.plan?.perTypeSaleDate.get(entry.lot.id) ?? null;
  return date;
}

// Per-type lots are sold whole in their first sellable year (H36a, H36b); qualified tranches from their anchor year.
function eligibleIn(entry: EngineLot, year: number, spec: Spec): boolean {
  if (spec.plan !== null) {
    if (!isQualifiedRsu(entry.lot)) {
      const date = planPerTypeDate(entry, spec);
      return date !== null && yearOf(date) === year;
    }
    return yearOf(anchorOf(entry.lot, spec)) <= year;
  }
  const anchorYear = yearOf(anchorOf(entry.lot, spec));
  if (!isQualifiedRsu(entry.lot)) return year === Math.max(anchorYear, spec.start);
  return anchorYear <= year;
}

function compareText(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

function vestOf(lot: Lot): number {
  return lot.kind === "RSU" ? lot.vestPricePerShare : 0;
}

// Candidate order (runway design §5): sale date, then the ordering key, then id. The ordering key only
// separates lots sharing a sale date, because the sale date comes first.
function compareCandidates(a: EngineLot, b: EngineLot, year: number, spec: Spec): number {
  const saleOrder = compareText(
    saleDateIn(anchorOf(a.lot, spec), year, spec.params),
    saleDateIn(anchorOf(b.lot, spec), year, spec.params),
  );
  if (saleOrder !== 0) return saleOrder;
  const keyOrder = spec.params.ordering === "lowAcquisitionFirst" ? vestOf(a.lot) - vestOf(b.lot) : 0;
  return keyOrder || compareText(a.lot.availableFromDate, b.lot.availableFromDate) || compareText(a.lot.id, b.lot.id);
}

function salePriceIn(lot: Lot, year: number, spec: Spec): number {
  return lot.currentPricePerShare * priceFactor(spec.params, spec.ctx, year);
}

// Acquisition gain per share of a qualified sale (gains.ts); zero for any other lot, which uses no room.
function basisOf(lot: Lot, salePrice: number, rules: TaxRules): number {
  return isQualifiedRsu(lot) ? qualifiedBase(lot, 1, salePrice, rules) : 0;
}

function floorTo(value: number, decimals: number): number {
  const scale = 10 ** decimals;
  return Math.floor(value * scale + EPS) / scale;
}

// Shares a qualified tranche can sell in the room left. A tranche that fits whole is sold whole, exactly.
// Refresh tranches sell integers (H39); dossier lots sell to 1e-6.
function cappedShares(held: number, room: number, basis: number, isRefresh: boolean): number {
  if (basis <= 0 || Math.max(0, room) / basis >= held) return held;
  const raw = Math.max(0, room) / basis;
  return floorTo(raw, isRefresh ? 0 : DOSSIER_DECIMALS);
}

function priorQualifiedGain(ctx: ClientContext, year: number): number {
  return ctx.realizedGains
    .filter((entry) => entry.year === year)
    .reduce((sum, entry) => sum + entry.qualifiedGain, 0);
}

// Backlog held at the start of the year (§3.4): pre-existing lots (acquired before y) sellable by
// 31 December of y, all of them, per-type included. Held is read from the start-of-year ledger.
function backlogAtYearStart(lots: readonly EngineLot[], ledger: LedgerEntry[], year: number): number {
  let sum = 0;
  const yearEnd = `${year}-12-31`;
  for (const entry of lots) {
    if (acquisitionYear(entry.lot) >= year) continue;
    if (entry.lot.availableFromDate > yearEnd) continue;
    sum += heldOf(ledger, entry.lot.id);
  }
  return sum;
}

// The PALIER step (§4.1, H56): exactly floor(m · S_y) backlog shares of the QUALIFIED block (the pace grid
// governs qualified tranches; per-type lots follow their mapped dates), taken in candidate order, each lot
// floored to its own precision. The remaining capacity never goes negative; a zero floor sells nothing.
function sellPalier(
  lots: readonly EngineLot[],
  startLedger: LedgerEntry[],
  ledger: LedgerEntry[],
  year: number,
  spec: Spec,
  out: SaleTranche[],
): LedgerEntry[] {
  const m = spec.plan === null ? null : spec.plan.maxYearShare;
  if (m === null) throw new Error('plan mode: a "palier" pace requires maxYearShare in (0, 1]');
  let remaining = floorTo(m * backlogAtYearStart(lots, startLedger, year), DOSSIER_DECIMALS);
  if (remaining <= 0) return ledger;
  const yearEnd = `${year}-12-31`;
  const backlog = lots.filter(
    (entry) =>
      isQualifiedRsu(entry.lot) &&
      acquisitionYear(entry.lot) < year &&
      entry.lot.availableFromDate <= yearEnd &&
      heldOf(ledger, entry.lot.id) > 0,
  );
  backlog.sort((a, b) => compareCandidates(a, b, year, spec));
  let next = ledger;
  for (const entry of backlog) {
    if (remaining <= 0) break;
    const held = heldOf(next, entry.lot.id);
    const take = floorTo(Math.min(held, remaining), entry.origin === "refresh" ? 0 : DOSSIER_DECIMALS);
    next = sellTranche(next, entry, year, take, spec, out);
    remaining = Math.max(0, remaining - take);
  }
  return next;
}

function reasonOf(
  entry: EngineLot,
  year: number,
  shares: number,
  held: number,
  spec: Spec,
): SaleTranche["reason"] {
  // R-11: every tranche of an optimizer candidate is "optimized", whatever its cause.
  if (spec.plan !== null) return "optimized";
  if (!isQualifiedRsu(entry.lot)) return "perTypePolicy";
  const waiting = spec.strategy !== "regular" && spec.params.waitYears > 0;
  if (waiting && year === yearOf(anchorOf(entry.lot, spec))) return "waiting";
  if (entry.origin === "refresh" && year === spec.end) return "refreshWindow";
  return shares < held - EPS ? "cap" : "sellable";
}

// Records one projected sale and returns the new ledger. A zero-share sale is not a tranche.
function sellTranche(
  ledger: LedgerEntry[],
  entry: EngineLot,
  year: number,
  shares: number,
  spec: Spec,
  out: SaleTranche[],
  saleDateOverride?: string,
): LedgerEntry[] {
  if (!(shares > 0)) return ledger;
  const held = heldOf(ledger, entry.lot.id);
  out.push({
    lotId: entry.lot.id,
    label: entry.lot.label,
    year,
    saleDate: saleDateOverride ?? saleDateIn(anchorOf(entry.lot, spec), year, spec.params),
    shares,
    fractionOfHeld: shares / held,
    reason: reasonOf(entry, year, shares, held, spec),
  });
  return recordSale(ledger, entry.lot.id, year, shares);
}

// Plan-mode qualified branch (§4.1): one pace per year — a numeric euro-room multiplier of the target,
// "all" (the whole held pool), "palier" (floor(maxYearShare · S_y) backlog shares), or absent (no sale).
function sellQualifiedPlanYear(
  qualified: readonly EngineLot[],
  lots: readonly EngineLot[],
  startLedger: LedgerEntry[],
  ledger: LedgerEntry[],
  year: number,
  spec: Spec,
  out: SaleTranche[],
): LedgerEntry[] {
  const pace = spec.plan?.paceByYear.get(year);
  if (pace === "all") return sellWholePool(qualified, ledger, year, spec, out);
  if (pace === "palier") return sellPalier(lots, startLedger, ledger, year, spec, out);
  const p = typeof pace === "number" ? pace : 0;
  let room = targetRoomFor(spec.params.targetAnnualAcquisitionGain * p, priorQualifiedGain(spec.ctx, year));
  let next = ledger;
  for (const entry of qualified) {
    const held = heldOf(next, entry.lot.id);
    const basis = basisOf(entry.lot, salePriceIn(entry.lot, year, spec), spec.rules);
    const shares = cappedShares(held, room, basis, entry.origin === "refresh");
    room = Math.max(0, room - shares * basis);
    next = sellTranche(next, entry, year, shares, spec, out);
  }
  return next;
}

// The ALL branch: the whole held pool sells, the planning room is ignored (§4.1, the plan-mode B1).
function sellWholePool(
  qualified: readonly EngineLot[],
  ledger: LedgerEntry[],
  year: number,
  spec: Spec,
  out: SaleTranche[],
): LedgerEntry[] {
  let next = ledger;
  for (const entry of qualified) {
    next = sellTranche(next, entry, year, heldOf(next, entry.lot.id), spec, out);
  }
  return next;
}

// One year of the greedy: per-type lots first (they use no room), then qualified tranches in candidate order.
function sellYear(
  lots: readonly EngineLot[],
  ledger: LedgerEntry[],
  year: number,
  spec: Spec,
  out: SaleTranche[],
): LedgerEntry[] {
  const open = lots.filter((entry) => heldOf(ledger, entry.lot.id) > 0 && eligibleIn(entry, year, spec));
  let next = ledger;
  const perType = open.filter((candidate) => !isQualifiedRsu(candidate.lot));
  perType.sort((a, b) => compareCandidates(a, b, year, spec));
  for (const entry of perType) {
    // Plan mode: the lot sells whole on its mapped date (exactly that date); null never reaches here.
    const date = spec.plan === null ? undefined : planPerTypeDate(entry, spec) ?? undefined;
    next = sellTranche(next, entry, year, heldOf(next, entry.lot.id), spec, out, date);
  }
  const qualified = open.filter((candidate) => isQualifiedRsu(candidate.lot));
  qualified.sort((a, b) => compareCandidates(a, b, year, spec));
  if (spec.plan !== null) return sellQualifiedPlanYear(qualified, lots, ledger, next, year, spec, out);
  let room = targetRoomFor(spec.params.targetAnnualAcquisitionGain, priorQualifiedGain(spec.ctx, year));
  for (const entry of qualified) {
    const held = heldOf(next, entry.lot.id);
    const basis = basisOf(entry.lot, salePriceIn(entry.lot, year, spec), spec.rules);
    const shares = spec.strategy === "waitLiquidateAll"
      ? held
      : cappedShares(held, room, basis, entry.origin === "refresh");
    room = Math.max(0, room - shares * basis);
    next = sellTranche(next, entry, year, shares, spec, out);
  }
  return next;
}

// Projected calendar of one strategy (runway design §3.2). Pure: the lots are not mutated (R3, RW-18).
export function buildSchedule(
  lots: readonly EngineLot[],
  params: RunwayParams,
  rules: TaxRules,
  ctx: ClientContext,
  strategy: Strategy,
  plan?: PlanVector,
): StrategyCalendar {
  checkRunwayParams(params);
  checkTargetAgainstRules(params, rules);
  if (plan !== undefined) checkPlan(plan, lots);
  const start = sessionYear(params);
  const spec: Spec = { params, rules, ctx, strategy, start, end: start + params.horizonYears - 1, plan: plan ?? null };
  const tranches: SaleTranche[] = [];
  let ledger = openLedger(lots);
  for (let year = spec.start; year <= spec.end; year++) {
    ledger = sellYear(lots, ledger, year, spec, tranches);
  }
  return { tranches, ledger };
}
