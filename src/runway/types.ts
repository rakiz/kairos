import type { Lot } from "../types/domain";

// Order of the lots that share a sale date (D8, runway design §5). Across sale dates the engine's order wins.
export type Ordering = "fifo" | "lowAcquisitionFirst";

// regular: qualified tranches sell from their sellable date under the capped greedy.
// waitLiquidateAll (B1): each qualified tranche sells at its anchor, the cap ignored (H40).
// waitThenCapped (B2): each qualified tranche waits to its anchor, then the capped greedy applies.
export type Strategy = "regular" | "waitLiquidateAll" | "waitThenCapped";

// The optimizer's decision vector (optimizer design §4, §6.2); the `plan` argument of buildSchedule.
// DV-8: the type extends the §6.2 literal shape with "palier" + maxYearShare, per §4.1/H56.
// Readonly: the search never mutates a candidate.
export interface PlanVector {
  // One pace per horizon year: a non-negative euro-room multiplier of the target (p · target), "all"
  // (sell the held pool of qualified tranches, room ignored), or "palier" (sell floor(maxYearShare · S_y)
  // backlog shares, H56). A missing year behaves as pace 0.
  paceByYear: ReadonlyMap<number, number | "all" | "palier">;
  // One sale date per per-type lot (ISO yyyy-mm-dd), or null when the lot is never sold in the horizon.
  // The date is used exactly as given (the candidate set of §4.2 applies the session clamp when it builds them).
  perTypeSaleDate: ReadonlyMap<string, string | null>;
  // Palier fraction in (0, 1]; required when any year's pace is "palier", ignored otherwise.
  maxYearShare: number | null;
}

// The CGP's refresh inputs. The cadence is the plan's structure, read from the rules (RefreshCadence).
export interface RefreshInput {
  // EUR of vest value of the one annual grant (H32). 0 means no refresh.
  annualGrantValueEur: number;
  // Reference price of the vest-price path (H42), EUR per share.
  referencePricePerShare: number;
}

// Session parameters (runway design §3.1). Held in the session, never persisted.
export interface RunwayParams {
  // D3 planning cap, EUR of acquisition gain per year; 0 < target <= legalThreshold.
  targetAnnualAcquisitionGain: number;
  ordering: Ordering;
  refresh: RefreshInput;
  // Integer 1..15 (H41).
  horizonYears: number;
  // Integer >= 0; anchors the qualified tranches per tranche (R14).
  waitYears: number;
  // Session day (single clock); its year is the first simulated year.
  sessionDayIso: string;
}

// A lot as the engine receives it. The lot is the stored one (original soldShares) or a synthetic refresh tranche.
export interface EngineLot {
  lot: Lot;
  origin: "dossier" | "refresh";
}

// Projected holdings of one lot. Display only: the engine never reads it.
export interface LedgerEntry {
  lotId: string;
  // Shares held when the projection starts (shares minus the dossier's soldShares).
  heldShares: number;
  // Shares the schedule sells in each year.
  soldProjected: Record<number, number>;
  remainingAtEnd: number;
}

// One projected sale of the calendar.
export interface SaleTranche {
  lotId: string;
  label: string;
  year: number;
  saleDate: string;
  // Dossier shares rounded down to 1e-6; refresh shares rounded down to an integer (H39).
  shares: number;
  // Shares sold over the shares held just before this sale.
  fractionOfHeld: number;
  // "optimized" marks a tranche of an optimizer candidate (R-11); Runway strategies never emit it.
  reason: "cap" | "sellable" | "waiting" | "perTypePolicy" | "refreshWindow" | "optimized";
}

export interface StrategyCalendar {
  tranches: SaleTranche[];
  ledger: LedgerEntry[];
}

export interface RefreshPlan {
  // Engine lots of the refresh tranches with shares > 0, in grant then tranche order.
  lots: EngineLot[];
  // Grant years inside the window (runway design §3.3).
  modelledGrants: number[];
  // First refresh grant year outside the window; null when there is no refresh at all.
  unmodelledGrantsFrom: number | null;
  // Modelled grants whose tranches all round down to zero shares (RW-7).
  grantsRoundedToZero: number[];
}

// The D19 channel of one year (runway design §3.7): the engine's netted salary and PFU sums, re-derived budget and exception.
export interface D19YearDisplay {
  // Engine cessionSalaryGain after loss netting (RW-19).
  salaryGain: number;
  // Engine cessionPfuGain after loss netting (RW-19).
  pfuGain: number;
  // Sum of the year's split budgetUsed, re-derived with the exported helpers.
  budgetUsed: number;
  // Count of the year's sales on which the lot-level exception applies.
  exceptionTranches: number;
  // "h20" when a sale of the year has no explicit financialPerformance (H20), else "acquisition".
  basis: "acquisition" | "h20";
  // The lossRiskAbsent value and its origin (§3.7).
  lossRiskAbsent: "false-import" | "true-saisi" | "true-manual";
}

// One row of the calendar. Computed rows carry the engine's figures; stock-only rows (R11) carry the stock only.
export interface StrategyYear {
  year: number;
  row: "computed" | "stockOnly";
  acquisitionGain: number | null;
  capConsumed: number | null;
  // acquisitionGain - capConsumed (R6); positive means the year is over the cap.
  overshoot: number | null;
  d19: D19YearDisplay | null;
  // EUR: sellable qualified shares still held at year end, valued on the price path (no tax).
  blockedStock: number;
  // Qualified shares held at year end (LEDGER).
  heldQualifiedEnd: number;
  householdTaxableBase: number | null;
  tmi: number | null;
  totalTax: number | null;
  // Per-row detail figures from YearTaxResult (design §7.2 item 8); null on stock-only rows.
  ir: number | null;
  ps: number | null;
  activityLevies: number | null;
  cehr: number | null;
  netProceeds: number | null;
  frozenAssumption: boolean;
  tranches: SaleTranche[];
}

// The projection of one strategy (runway design §3.1).
export interface StrategyResult {
  strategy: Strategy;
  // Engine span of the plan: first year to the N+1 year after the last event.
  engineSpan: { start: number; end: number };
  // Horizon intersected with the engine span (R8): the computed rows.
  rowSet: { from: number; to: number };
  years: StrategyYear[];
  // Refresh grant years inside the window (R9).
  modelledGrants: number[];
  // First refresh grant year outside the window, when a refresh exists.
  unmodelledGrantsFrom: number | null;
  computedYears: number;
  blockedYears: number;
  overshootYears: number;
  maxTmi: number | null;
  // Sum of totalTax over the computed rows.
  totalTaxHorizon: number;
  // Shares held after the last horizon year, refresh shares included.
  residualHeldAtEnd: number;
  // Tax of the N+1 row when that row is outside the row set (signed); zero otherwise (R-f).
  pendingCsgCarry: number;
  ledger: LedgerEntry[];
}

// A FATAL result (runway design §7.2): the projection did not run. `error` is the engine's English message.
export interface RunwayError {
  readonly error: string;
}

export function isRunwayError(value: StrategyResult | RunwayError): value is RunwayError {
  return "error" in value;
}
