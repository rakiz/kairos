// The optimizer's data shapes (optimizer design §6.2). Pure types; the metric math lives in objective.ts.

import type { EngineLot, PlanVector, RunwayParams, SaleTranche, Strategy } from "../runway/types";
import type { SaleEvent, YearPlanResult, RulesResolver } from "../types/api";
import type { ClientContext } from "../types/domain";

// Where a candidate comes from: a seed of the search (wave O2) or a Runway strategy scored as-is (§6.1).
export type CandidateOrigin = "search-S0" | "search-S1" | Strategy;

// One candidate under evaluation (§6.2): the decision vector and the projected calendar it yields
// (`buildSchedule` with `plan`, or a plan-less Runway strategy). Read-only everywhere.
export interface Candidate {
  paceByYear: PlanVector["paceByYear"];
  perTypeSaleDate: PlanVector["perTypeSaleDate"];
  tranches: readonly SaleTranche[];
  origin: CandidateOrigin;
}

// Q-H (§3.1, §8.1): how the residual is valued inside the metric.
// netLiquidation: the residual is sold on 1 January E+1, taxed by the engine, inside the same plan call.
// grossResidual: no sale; the residual is valued at price(E) × shares, undiscounted and untaxed (pro-holding).
export type TerminalValuation = "netLiquidation" | "grossResidual";

// The inputs of one evaluation (§3.2): the composed lot list (dossier copies + refresh, built ONCE per run).
export interface CandidateEvaluationInput {
  lots: readonly EngineLot[];
  params: RunwayParams;
  ctx: ClientContext;
  resolve: RulesResolver;
  candidate: Candidate;
  // Profile yield, a fraction (0.03), per D13/H52.
  r: number;
  terminalValuation: TerminalValuation;
}

// The scored candidate (§3.1, §3.5): engine RS rows plus the metric and the reported figures.
export interface CandidateEvaluation {
  // RS: engine rows ∩ [start, E+2] (§3.1 invariant (i)); the guardrails read the rows ≤ E (§3.3).
  rows: readonly YearPlanResult[];
  // W_r (§3.1): Σ over RS of N_y·(1+r)^(E−y), the terminal valuation included.
  w: number;
  // C_r (D-7): the same sum restricted to y ≤ E — the plan cash discounted to E, the de-concentration denominator.
  cashToE: number;
  // Shares sold in the horizon / U (§3.5). U is the sellable universe at the session day.
  conversion: number;
  // Shares still held at E (all lots, unsellable included) and their gross value on the price path at E.
  residualShares: number;
  residualValueAtE: number;
  // residualValueAtE / (residualValueAtE + C_r) (§3.5, OPT-16); 0 when the position is empty.
  deconcentration: number;
  // Shares held at E in lots sellable only after 31 December E — the backlog flag (§3.5).
  unsellableShares: number;
  // The terminal-liquidation scoring events ([] under grossResidual or when nothing is sellable by E).
  scoringSales: readonly SaleEvent[];
}
