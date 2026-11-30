import type { RulesResolver } from "../types/api";
import type { ClientContext } from "../types/domain";
import type { RefreshCadence, TaxRules } from "../types/rules";
import { projectStrategy } from "./project";
import type { EngineLot, RunwayError, RunwayParams, Strategy, StrategyResult } from "./types";

// The three strategies in the order the UI lists them: regular, B1 liquidate-all, B2 wait-then-capped.
export const STRATEGIES: readonly Strategy[] = ["regular", "waitLiquidateAll", "waitThenCapped"];

// One projection per strategy on the same inputs; a FATAL outcome is the same for all three.
export function compareStrategies(
  lots: readonly EngineLot[],
  params: RunwayParams,
  rules: TaxRules,
  ctx: ClientContext,
  resolveRules: RulesResolver,
  cadence: RefreshCadence,
): (StrategyResult | RunwayError)[] {
  return STRATEGIES.map((strategy) => projectStrategy(lots, params, rules, ctx, strategy, resolveRules, cadence));
}
