import { qualifiedBase } from "../engine/gains";
import { yearOf } from "../engine/year";
import type { ClientContext, Lot, RsuLot } from "../types/domain";
import type { TaxRules } from "../types/rules";
import { addMonths } from "./dates";
import { heldOf, openLedger, recordSale } from "./ledger";
import { checkRunwayParams, checkTargetAgainstRules, priceFactor, sessionYear } from "./params";
import type {
  EngineLot,
  LedgerEntry,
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
}

// Qualified RSU is the only kind the cap and the wait apply to (H30, H36a, H36b).
function isQualifiedRsu(lot: Lot): lot is RsuLot {
  return lot.kind === "RSU" && lot.isQualified;
}

// Earliest date a tranche may sell. Per-type lots sell from their sellable date; qualified tranches wait
// per tranche (R14): sellable + waitYears, or the sellable date itself under the regular strategy.
function anchorOf(lot: Lot, spec: Spec): string {
  if (!isQualifiedRsu(lot) || spec.strategy === "regular") return lot.availableFromDate;
  return addMonths(lot.availableFromDate, 12 * spec.params.waitYears);
}

// A sale never precedes its year's floor: the session day in the session year, else 1 January (H34).
function saleDateIn(anchor: string, year: number, params: RunwayParams): string {
  const floor = year === sessionYear(params) ? params.sessionDayIso : `${year}-01-01`;
  return anchor > floor ? anchor : floor;
}

// Per-type lots are sold whole in their first sellable year (H36a, H36b); qualified tranches from their anchor year.
function eligibleIn(entry: EngineLot, year: number, spec: Spec): boolean {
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

function reasonOf(
  entry: EngineLot,
  year: number,
  shares: number,
  held: number,
  spec: Spec,
): SaleTranche["reason"] {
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
): LedgerEntry[] {
  if (!(shares > 0)) return ledger;
  const held = heldOf(ledger, entry.lot.id);
  out.push({
    lotId: entry.lot.id,
    label: entry.lot.label,
    year,
    saleDate: saleDateIn(anchorOf(entry.lot, spec), year, spec.params),
    shares,
    fractionOfHeld: shares / held,
    reason: reasonOf(entry, year, shares, held, spec),
  });
  return recordSale(ledger, entry.lot.id, year, shares);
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
    next = sellTranche(next, entry, year, heldOf(next, entry.lot.id), spec, out);
  }
  const qualified = open.filter((candidate) => isQualifiedRsu(candidate.lot));
  qualified.sort((a, b) => compareCandidates(a, b, year, spec));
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
): StrategyCalendar {
  checkRunwayParams(params);
  checkTargetAgainstRules(params, rules);
  const start = sessionYear(params);
  const spec: Spec = { params, rules, ctx, strategy, start, end: start + params.horizonYears - 1 };
  const tranches: SaleTranche[] = [];
  let ledger = openLedger(lots);
  for (let year = spec.start; year <= spec.end; year++) {
    ledger = sellYear(lots, ledger, year, spec, tranches);
  }
  return { tranches, ledger };
}
