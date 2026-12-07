// Deterministic coordinate descent on the plan family (optimizer design §5). Pure: the only side
// effects are the engine calls evaluateCandidate performs (intended, one per evaluation) and the
// optional onMove trace hook used by tests (OPT-8). No tax math here (§6.4); feasibility is a filter.

import { acquisitionYear, yearOf } from "../engine/year";
import type { TaxRules } from "../types/rules";
import type { ClientContext } from "../types/domain";
import { marginalRate } from "../engine/household";
import { buildSchedule, saleDateIn } from "../runway/schedule";
import { sessionYear } from "../runway/params";
import type { EngineLot, PlanVector, RunwayParams } from "../runway/types";
import type { RulesResolver, YearPlanResult } from "../types/api";
import { evaluateCandidate, firstDayAfter } from "./objective";
import type { Candidate, CandidateEvaluation, TerminalValuation } from "./types";

export const W_TOLERANCE = 0.005;

const YEAR_END = (year: number): string => `${year}-12-31`;

// One pace value per horizon year. "palier" is only legal when the run carries a maxYearShare (§4.1);
// the grid builder enforces that, so a resolved grid never contains a dangling "palier".
export type PaceStep = number | "palier" | "all";

export interface SearchBasis {
  lots: readonly EngineLot[];
  params: RunwayParams;
  rules: TaxRules;
  ctx: ClientContext;
  resolve: RulesResolver;
  terminalValuation: TerminalValuation;
}

// Shared qualified-RSU predicate (the block the pace grid governs; everything else is per-type).
export const isQualifiedRsuLot = (lot: EngineLot["lot"]): boolean =>
  lot.kind === "RSU" && lot.isQualified;

// Per-type lots are everything the qualified pace block does not govern (§4.2). Sorted by lot id,
// the fixed order §5.3 uses for the per-type coordinates.
export function perTypeLotsOf(lots: readonly EngineLot[]): EngineLot[] {
  return lots.filter((entry) => !isQualifiedRsuLot(entry.lot)).sort((a, b) => (a.lot.id < b.lot.id ? -1 : a.lot.id > b.lot.id ? 1 : 0));
}

// The step grid S = paceSteps ∪ ({PALIER} when maxYearShare ≠ null) ∪ {ALL} (§4.1).
export function gridSteps(paceSteps: readonly number[], maxYearShare: number | null): PaceStep[] {
  if (paceSteps.length === 0 || !paceSteps.every((step) => Number.isFinite(step) && step >= 0)) {
    throw new Error("gridSteps needs non-empty finite paceSteps >= 0");
  }
  const grid: PaceStep[] = [...paceSteps];
  if (maxYearShare !== null) grid.push("palier");
  grid.push("all");
  return grid;
}

// C_L ∪ { null } (§4.2): one saleDateIn candidate per in-range year (clamped so nothing precedes the
// session year), plus firstDayAfter(availableFromDate, riskLossHoldingYears) when its year is in range,
// plus « no sale ». Deduplicated preserving the in-range order (OPT-9c asserts the clamp).
export function perTypeCandidateDates(
  lot: EngineLot["lot"],
  params: RunwayParams,
  E: number,
  riskLossHoldingYears: number,
): (string | null)[] {
  const start = Math.max(yearOf(lot.availableFromDate), sessionYear(params));
  const dates: (string | null)[] = [];
  for (let year = start; year <= E; year++) dates.push(saleDateIn(lot.availableFromDate, year, params));
  const boundary = firstDayAfter(lot.availableFromDate, riskLossHoldingYears);
  const boundaryYear = yearOf(boundary);
  if (boundaryYear >= start && boundaryYear <= E && !dates.includes(boundary)) dates.push(boundary);
  dates.push(null);
  return dates;
}

// Builds a candidate through the plan-mode schedule (§6.2, never a copy of the scheduler). The strategy
// argument is ignored in plan mode; "regular" is passed only to satisfy the signature.
export function buildCandidate(
  basis: SearchBasis,
  paceByYear: ReadonlyMap<number, number | "all" | "palier">,
  perTypeSaleDate: ReadonlyMap<string, string | null>,
  maxYearShare: number | null,
  origin: Candidate["origin"],
): Candidate {
  const plan: PlanVector = { paceByYear, perTypeSaleDate, maxYearShare };
  const calendar = buildSchedule(basis.lots, basis.params, basis.rules, basis.ctx, "regular", plan);
  return { paceByYear, perTypeSaleDate, tranches: calendar.tranches, origin };
}

export type FilterRule = "CEHR" | "TMI" | "palier";
export interface FilterViolation {
  rule: FilterRule;
  year: number;
}

export interface FilterConfig {
  start: number;
  E: number;
  avoidCehr: boolean;
  tmiCeiling: number | null;
  maxYearShare: number | null;
  rules: TaxRules;
  ctx: ClientContext;
  lots: readonly EngineLot[];
}

// Guardrails read the computed rows of [start, E] only (§3.3, F-7): CEHR of other income is guarded too,
// by design (the CGP forbids the exposure outright, not the RSU-specific part). Rows the engine did not
// emit do not appear here and contribute no CEHR.
export function guardrailViolation(
  rows: readonly { year: number; result: { cehr: number; householdTaxableBase: number } }[],
  config: FilterConfig,
): FilterViolation | null {
  let found: FilterViolation | null = null;
  const keep = (year: number, rule: FilterRule): void => {
    if (found === null || year < found.year) found = { rule, year };
  };
  for (const row of rows) {
    if (row.year < config.start || row.year > config.E) continue;
    if (config.avoidCehr && row.result.cehr > W_TOLERANCE) keep(row.year, "CEHR");
    if (config.tmiCeiling !== null) {
      const tmi = marginalRate(row.result.householdTaxableBase / config.ctx.householdParts, config.rules.incomeTax.scalePerPart);
      if (tmi > config.tmiCeiling) keep(row.year, "TMI");
    }
  }
  return found;
}

// Rolling palier (§3.4, D-4): S_y = stock held at the START of y, sellable by 31 December of y, from lots
// acquired before y (engine copies + refresh), minus the candidate's own earlier sales of those lots. The
// numerator counts ALL shares sold in y from pre-existing lots, per-type included (D-5); vest-year sales
// are in neither. Violation ⇒ the caller labels, it is never an error.
export function palierViolation(
  tranches: readonly { lotId: string; year: number; shares: number }[],
  lots: readonly EngineLot[],
  maxYearShare: number | null,
  start: number,
  E: number,
): FilterViolation | null {
  if (maxYearShare === null) return null;
  const byId = new Map(lots.map((entry) => [entry.lot.id, entry.lot]));
  for (let year = start; year <= E; year++) {
    let base = 0;
    let numerator = 0;
    for (const entry of lots) {
      const lot = entry.lot;
      if (acquisitionYear(lot) >= year || lot.availableFromDate > YEAR_END(year)) continue;
      const soldBefore = tranches.reduce((sum, t) => (t.lotId === lot.id && t.year < year ? sum + t.shares : sum), 0);
      base += lot.shares - lot.soldShares - soldBefore;
    }
    for (const tranche of tranches) {
      if (tranche.year !== year) continue;
      const lot = byId.get(tranche.lotId);
      if (lot !== undefined && acquisitionYear(lot) < year) numerator += tranche.shares;
    }
    if (numerator > maxYearShare * base + 1e-6) return { rule: "palier", year };
  }
  return null;
}

// Earliest year wins across both filter families; a same-year tie prefers the palier (§3.4): the CGP's
// cap is the plan-shaping choice, and the default-configuration Runway regular candidate violates both at
// 2026 on F-PAL (OPT-3 non-vacuity pins the « hors palier » label there). Deterministic.
const RULE_ORDER: Record<FilterRule, number> = { palier: 0, CEHR: 1, TMI: 2 };

// The active filter, if any (§3.3, §3.4): the violation with the earliest year wins; ties break palier,
// then CEHR, then TMI (deterministic). Null = feasible.
export function filterViolation(
  evaluation: CandidateEvaluation,
  candidate: Candidate,
  config: FilterConfig,
): FilterViolation | null {
  const violations: FilterViolation[] = [];
  const guard = guardrailViolation(evaluation.rows, config);
  if (guard !== null) violations.push(guard);
  const palier = palierViolation(candidate.tranches, config.lots, config.maxYearShare, config.start, config.E);
  if (palier !== null) violations.push(palier);
  let best: FilterViolation | null = null;
  for (const violation of violations) {
    if (best === null || violation.year < best.year || (violation.year === best.year && RULE_ORDER[violation.rule] < RULE_ORDER[best.rule])) {
      best = violation;
    }
  }
  return best;
}

// F3-bis labels, built here so the screen and the tests read one source (§9.1).
export function violationLabel(violation: FilterViolation): string {
  if (violation.rule === "palier") return `hors palier : année ${violation.year}`;
  return `hors garde-fous : ${violation.rule}, première année ${violation.year}`;
}

// UI-facing reads of the SAME filter facts (§3.4, §3.3). They never change a verdict: palierViolation
// above stays the single source of feasibility; these only expose per-year details and the row TMI.

// The years where the rolling cap is reached (or exceeded) by pre-existing shares, F-3 vest-year sales excluded.
export function palierBindingYearsOf(
  tranches: readonly { lotId: string; year: number; shares: number }[],
  lots: readonly EngineLot[],
  maxYearShare: number | null,
  start: number,
  E: number,
): number[] {
  if (maxYearShare === null) return [];
  const byId = new Map(lots.map((entry) => [entry.lot.id, entry.lot]));
  const years: number[] = [];
  for (let year = start; year <= E; year += 1) {
    let base = 0;
    let numerator = 0;
    for (const entry of lots) {
      const lot = entry.lot;
      if (acquisitionYear(lot) >= year || lot.availableFromDate > YEAR_END(year)) continue;
      const before = tranches.reduce((sum, t) => sum + (t.lotId === lot.id && t.year < year ? t.shares : 0), 0);
      base += lot.shares - lot.soldShares - before;
    }
    for (const tranche of tranches) {
      if (tranche.year === year && byId.has(tranche.lotId) && acquisitionYear(byId.get(tranche.lotId)!) < year) {
        numerator += tranche.shares;
      }
    }
    if (numerator > 0 && base > 0 && numerator >= maxYearShare * base - 1e-6) years.push(year);
  }
  return years;
}

// Fresh shares sold in their own acquisition year (F-3): outside the cap and named on the screen.
export function freshSharesSoldByYearOf(
  tranches: readonly { lotId: string; year: number; shares: number }[],
  lots: readonly EngineLot[],
  start: number,
  E: number,
): { year: number; shares: number }[] {
  const byId = new Map(lots.map((entry) => [entry.lot.id, entry.lot]));
  const byYear = new Map<number, number>();
  for (const tranche of tranches) {
    if (tranche.year < start || tranche.year > E) continue;
    const lot = byId.get(tranche.lotId);
    if (lot !== undefined && acquisitionYear(lot) >= tranche.year) {
      byYear.set(tranche.year, (byYear.get(tranche.year) ?? 0) + tranche.shares);
    }
  }
  return [...byYear].sort((a, b) => a[0] - b[0]).map(([year, shares]) => ({ year, shares }));
}

// Maximal row TMI over [start, E]: the same derivation as guardrailViolation (§3.3), no new tax math.
export function maxTmiOf(rows: readonly YearPlanResult[], config: FilterConfig): number | null {
  let max: number | null = null;
  for (const row of rows) {
    if (row.year < config.start || row.year > config.E) continue;
    const tmi = marginalRate(row.result.householdTaxableBase / config.ctx.householdParts, config.rules.incomeTax.scalePerPart);
    if (max === null || tmi > max) max = tmi;
  }
  return max;
}

export type Feasibility = (candidate: Candidate, evaluation: CandidateEvaluation) => boolean;
export type StopReason = "converged" | "passes" | "budget";

export interface DescentOptions {
  basis: SearchBasis;
  grid: readonly PaceStep[];
  perTypeLots: readonly EngineLot[];
  start: Candidate;
  r: number;
  maxPasses: number;
  maxEvaluationsPerSeed: number;
  isFeasible: Feasibility;
  maxYearShare: number | null;
  // OPT-8 trace hook; not used by the run. Called with (fromW, toW) on every accepted move.
  onMove?: (fromW: number, toW: number) => void;
  // Accounting hook; not used by the run. Called once per evaluation (the seed included), before the
  // engine call — lets the caller count attempts even when an evaluation throws (F2 accounting).
  onEvaluation?: () => void;
}

export interface DescentResult {
  candidate: Candidate;
  evaluation: CandidateEvaluation;
  seedW: number;
  stopReason: StopReason;
  evaluations: number;
  passes: number;
}

// Alternatives for one coordinate, built against the CURRENT vector (accepted moves accumulate inside a
// pass, §5.3). The order is the grid order, which keeps the walk deterministic.
function paceAlternatives(
  current: Candidate,
  year: number,
  grid: readonly PaceStep[],
  basis: SearchBasis,
  maxYearShare: number | null,
): Candidate[] {
  const currentPace = current.paceByYear.get(year);
  const out: Candidate[] = [];
  for (const step of grid) {
    if (step === currentPace) continue;
    const paces = new Map(current.paceByYear);
    paces.set(year, step);
    out.push(buildCandidate(basis, paces, new Map(current.perTypeSaleDate), maxYearShare, current.origin));
  }
  return out;
}

function perTypeAlternatives(
  current: Candidate,
  entry: EngineLot,
  E: number,
  riskLossHoldingYears: number,
  basis: SearchBasis,
  maxYearShare: number | null,
): Candidate[] {
  const dates = perTypeCandidateDates(entry.lot, basis.params, E, riskLossHoldingYears);
  const currentDate = current.perTypeSaleDate.get(entry.lot.id) ?? null;
  const out: Candidate[] = [];
  for (const date of dates) {
    if (date === currentDate) continue;
    const perType = new Map(current.perTypeSaleDate);
    perType.set(entry.lot.id, date);
    out.push(buildCandidate(basis, new Map(current.paceByYear), perType, maxYearShare, current.origin));
  }
  return out;
}

// The mutable state of one descent: the running counter (every evaluateCandidate call counts, OPT-7) and
// the incumbent vector with its evaluation. Passed by reference through tryCoordinate.
interface DescentWalk {
  maxEvaluationsPerSeed: number;
  isFeasible: Feasibility;
  maxYearShare: number | null;
  onMove: DescentOptions["onMove"];
  evaluate: (candidate: Candidate) => CandidateEvaluation;
  evaluations: number;
  current: Candidate;
  currentEval: CandidateEvaluation;
  currentW: number;
  moved: boolean;
}

function tryCoordinate(walk: DescentWalk, alternatives: Candidate[]): "ok" | "budget" {
  const { maxEvaluationsPerSeed, isFeasible } = walk;
  let best: { candidate: Candidate; evaluation: CandidateEvaluation } | null = null;
  for (const candidate of alternatives) {
    if (walk.evaluations >= maxEvaluationsPerSeed) {
      // Keep the best feasible alternative seen in this coordinate before stopping (OPT-7: best-so-far).
      applyBest(walk, best);
      return "budget";
    }
    walk.evaluations++;
    const evaluation = walk.evaluate(candidate);
    if (!isFeasible(candidate, evaluation)) continue;
    if (best === null || evaluation.w > best.evaluation.w) best = { candidate, evaluation };
  }
  applyBest(walk, best);
  return "ok";
}

// Best improvement per coordinate, strict W_TOLERANCE threshold (§5.3). Applies the alternative and the
// trace hook when it improves the incumbent; records the move.
function applyBest(
  walk: DescentWalk,
  best: { candidate: Candidate; evaluation: CandidateEvaluation } | null,
): void {
  if (best === null || best.evaluation.w <= walk.currentW + W_TOLERANCE) return;
  walk.onMove?.(walk.currentW, best.evaluation.w);
  walk.current = best.candidate;
  walk.currentEval = best.evaluation;
  walk.currentW = best.evaluation.w;
  walk.moved = true;
}

// Coordinate descent (§5.3). The seed candidate is evaluated first and counts against the seed's budget;
// every alternative evaluated afterwards counts too (OPT-7). Budget exhaustion is a hard counter check,
// never a wall-clock stop (§5.1).
export function descendFrom(options: DescentOptions): DescentResult {
  const { basis, start, r, maxPasses, maxEvaluationsPerSeed, isFeasible } = options;
  if (!Number.isInteger(maxPasses) || maxPasses < 1) throw new Error("descendFrom needs maxPasses an integer >= 1");
  if (!Number.isInteger(maxEvaluationsPerSeed) || maxEvaluationsPerSeed < 1) {
    throw new Error("descendFrom needs maxEvaluationsPerSeed an integer >= 1");
  }
  if (options.grid.length === 0) throw new Error("descendFrom needs a non-empty grid");
  const startYear = sessionYear(basis.params);
  const E = startYear + basis.params.horizonYears - 1;
  const evaluate = (candidate: Candidate): CandidateEvaluation => {
    options.onEvaluation?.();
    return evaluateCandidate({
      lots: basis.lots,
      params: basis.params,
      ctx: basis.ctx,
      resolve: basis.resolve,
      candidate,
      r,
      terminalValuation: basis.terminalValuation,
    });
  };
  const seedEval = evaluate(start);
  const walk: DescentWalk = {
    maxEvaluationsPerSeed,
    isFeasible,
    maxYearShare: options.maxYearShare,
    onMove: options.onMove,
    evaluate,
    evaluations: 1,
    current: start,
    currentEval: seedEval,
    currentW: seedEval.w,
    moved: false,
  };
  const seedW = seedEval.w;
  let stopReason: StopReason | null = null;
  let passes = 0;
  for (let pass = 1; pass <= maxPasses && stopReason === null; pass++) {
    passes = pass;
    walk.moved = false;
    for (let year = startYear; year <= E && stopReason === null; year++) {
      const verdict = tryCoordinate(walk, paceAlternatives(walk.current, year, options.grid, basis, options.maxYearShare));
      if (verdict === "budget") stopReason = "budget";
    }
    for (const entry of options.perTypeLots) {
      if (stopReason !== null) break;
      const verdict = tryCoordinate(
        walk,
        perTypeAlternatives(walk.current, entry, E, basis.rules.cessionRegime.riskLossHoldingYears, basis, options.maxYearShare),
      );
      if (verdict === "budget") stopReason = "budget";
    }
    if (stopReason === null && !walk.moved) stopReason = "converged";
  }
  if (stopReason === null) stopReason = "passes";
  return { candidate: walk.current, evaluation: walk.currentEval, seedW, stopReason, evaluations: walk.evaluations, passes };
}
