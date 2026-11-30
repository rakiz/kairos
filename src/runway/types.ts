import type { Lot } from "../types/domain";

// Order of the lots that share a sale date (D8, runway design §5). Across sale dates the engine's order wins.
export type Ordering = "fifo" | "lowAcquisitionFirst";

// regular: qualified tranches sell from their sellable date under the capped greedy.
// waitLiquidateAll (B1): each qualified tranche sells at its anchor, the cap ignored (H40).
// waitThenCapped (B2): each qualified tranche waits to its anchor, then the capped greedy applies.
export type Strategy = "regular" | "waitLiquidateAll" | "waitThenCapped";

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
  reason: "cap" | "sellable" | "waiting" | "perTypePolicy" | "refreshWindow";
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
