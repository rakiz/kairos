import type { Lot } from "../types/domain";
import { isRunwayError, type EngineLot, type RunwayError, type Strategy, type StrategyResult } from "./types";

// One strategy's figures for the comparison strip (runway design §7.2). Display only: no ranking, no verb.
export interface AdviceLine {
  strategy: Strategy;
  blockedYears: number;
  overshootYears: number;
  maxTmi: number | null;
  totalTaxHorizon: number;
  residualHeldAtEnd: number;
}

export interface AdviceSummary {
  lines: AdviceLine[];
  // Messages of the strategies that did not project (FATAL); empty when all three projected.
  errors: string[];
  // Dossier shares still held before the projection (shares minus soldShares), across the lots.
  heldSharesAtStart: number;
}

function lineOf(result: StrategyResult): AdviceLine {
  return {
    strategy: result.strategy,
    blockedYears: result.blockedYears,
    overshootYears: result.overshootYears,
    maxTmi: result.maxTmi,
    totalTaxHorizon: result.totalTaxHorizon,
    residualHeldAtEnd: result.residualHeldAtEnd,
  };
}

// Summarises the compared strategies; the lots give the starting holdings the figures refer to.
export function adviceOf(results: readonly (StrategyResult | RunwayError)[], lots: readonly EngineLot[]): AdviceSummary {
  const heldSharesAtStart = lots.reduce((sum, entry) => sum + heldOf(entry.lot), 0);
  const projected = results.filter((result): result is StrategyResult => !isRunwayError(result));
  const errors = results.filter(isRunwayError).map((result) => result.error);
  return { lines: projected.map(lineOf), errors, heldSharesAtStart };
}

function heldOf(lot: Lot): number {
  return lot.shares - lot.soldShares;
}
