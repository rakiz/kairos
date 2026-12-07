// The optimizer run orchestrator (optimizer design §5.2-5.5, §6.1, §9.1). One run, three profiles.
// Seeds are computed once per run (r-independent candidates and filters); per profile the two seed
// descents carry their own evaluation budget; the three Runway strategies are scored on the SAME input
// basis via the same evaluation path, never from StrategyResult (§3.2). W_r is re-weighted per profile
// from the shared cash rows (§5.5): the profiles never trigger an extra simulatePlan call.

import { fatalMessage, messageOf } from "../runway/project";
import { refreshLots } from "../runway/refresh";
import { buildSchedule } from "../runway/schedule";
import { sessionYear } from "../runway/params";
import { acquisitionYear } from "../engine/year";
import { optimizerDefaultsOf } from "../config/resolveRules";
import { wMetric } from "./objective";
import type { YearPlanResult } from "../types/api";
import type { EngineLot, RunwayParams, Strategy } from "../runway/types";
import type { OptimizerDefaults, RefreshCadence, TaxRules } from "../types/rules";
import type { ClientContext } from "../types/domain";
import type { RulesResolver } from "../types/api";
import {
  buildCandidate,
  descendFrom,
  filterViolation,
  gridSteps,
  freshSharesSoldByYearOf,
  isQualifiedRsuLot,
  maxTmiOf,
  palierBindingYearsOf,
  perTypeLotsOf,
  violationLabel,
  type FilterConfig,
  type FilterRule,
  type FilterViolation,
  type SearchBasis,
  type StopReason,
} from "./search";
import { evaluateCandidate, netOf, residualsOf } from "./objective";
import type { Candidate, CandidateEvaluation, TerminalValuation } from "./types";

const PROFILE_ORDER = ["secure", "medium", "risky"] as const;
const RUNWAY_ORDER: readonly Strategy[] = ["regular", "waitThenCapped", "waitLiquidateAll"];

export type ProfileId = (typeof PROFILE_ORDER)[number];

export interface OptimizeInput {
  // Dossier copies (soldShares untouched, RW-18); the run composes the refresh lots itself, once.
  lots: readonly EngineLot[];
  params: RunwayParams;
  rules: TaxRules;
  ctx: ClientContext;
  resolve: RulesResolver;
  cadence: RefreshCadence;
  avoidCehr?: boolean;
  tmiCeiling?: number | null;
  maxYearShare?: number | null;
  terminalValuation?: TerminalValuation;
  paceSteps?: readonly number[];
  maxPasses?: number;
  maxEvaluationsPerSeed?: number;
}

export interface ResolvedSettings {
  avoidCehr: boolean;
  tmiCeiling: number | null;
  maxYearShare: number | null;
  terminalValuation: TerminalValuation;
  paceSteps: readonly number[];
  maxPasses: number;
  maxEvaluationsPerSeed: number;
}

export interface R21Boundary {
  // Vest value of the qualified stock sellable by 31 December E (§3.4, F-2/R-21): the basis of the euro steps.
  v: number;
  // 1.5 · target / maxYearShare (6 · target at 0.25); null when no palier is active.
  threshold: number | null;
  // true ⇒ every euro step sells <= 1.5 · target and so satisfies the cap: the palier is inert for them.
  palierInert: boolean;
}

export interface RankedCandidate {
  origin: Candidate["origin"];
  candidate: Candidate;
  // W under this profile's r, re-weighted from the shared rows (§5.5).
  w: number;
  feasible: boolean;
  violation: FilterViolation | null;
  label: string | null;
  conversion: number;
  residualShares: number;
  residualValueAtE: number;
  deconcentration: number;
  unsellableShares: number;
  rows: readonly YearPlanResult[];
  // UI-facing reads of the run's data (no derivation left in the screen): the engine span end, the
  // per-year cap facts and the maximal row TMI over [start, E] (§3.1, §3.4, §3.3).
  spanEnd: number;
  palierBindingYears: readonly number[];
  freshSharesSoldByYear: readonly { year: number; shares: number }[];
  tmiMax: number | null;
}

// The refresh facts the Runway shows as F5 (RW-7, RW-31), carried from the once-per-run refreshLots call.
export interface RefreshReport {
  modelledGrants: readonly number[];
  grantsRoundedToZero: readonly number[];
  unmodelledGrantsFrom: number | null;
}

export interface ProfileFinalResult {
  seed: "S0" | "S1";
  stopReason: StopReason;
  evaluations: number;
  passes: number;
  candidate: Candidate;
  w: number;
  seedW: number;
}

export type ProfileStatus = "ok" | "f2" | "f3";

export interface ProfileResult {
  id: ProfileId;
  r: number;
  status: ProfileStatus;
  f2Message: string | null;
  f3Rule: FilterRule | null;
  f4: ("S0" | "S1")[];
  p1FailureYear: number | null;
  p1Label: string | null;
  ownFinals: { S0: ProfileFinalResult | null; S1: ProfileFinalResult | null };
  candidates: RankedCandidate[];
  reportedBest: RankedCandidate | null;
}

export interface OptimizeResult {
  // "fatal" = F1 (global, no ranking anywhere): a gate failure or a seed-level engine throw.
  status: "ok" | "fatal";
  message: string | null;
  start: number;
  E: number;
  settings: ResolvedSettings;
  seeds: { s0Violation: FilterViolation | null; s1Built: boolean };
  p1FailureYear: number | null;
  r21: R21Boundary;
  runwayErrors: Partial<Record<Strategy, string>>;
  profiles: ProfileResult[];
  evaluationsTotal: number;
  refresh: RefreshReport;
}

const EMPTY_R21: R21Boundary = { v: 0, threshold: null, palierInert: false };
const EMPTY_REFRESH: RefreshReport = { modelledGrants: [], grantsRoundedToZero: [], unmodelledGrantsFrom: null };

function resolveSettings(input: OptimizeInput, defaults: OptimizerDefaults): ResolvedSettings {
  const settings: ResolvedSettings = {
    avoidCehr: input.avoidCehr ?? defaults.avoidCehrDefault,
    tmiCeiling: input.tmiCeiling !== undefined ? input.tmiCeiling : defaults.tmiCeilingDefault,
    maxYearShare: input.maxYearShare !== undefined ? input.maxYearShare : defaults.maxYearShareDefault,
    terminalValuation: input.terminalValuation ?? defaults.terminalValuationDefault,
    paceSteps: input.paceSteps ?? defaults.paceSteps,
    maxPasses: input.maxPasses ?? defaults.maxPasses,
    maxEvaluationsPerSeed: input.maxEvaluationsPerSeed ?? defaults.maxEvaluationsPerSeed,
  };
  if (settings.paceSteps.length === 0 || !settings.paceSteps.every((step) => Number.isFinite(step) && step >= 0)) {
    throw new Error("paceSteps must be non-empty finite values >= 0");
  }
  if (!Number.isInteger(settings.maxPasses) || settings.maxPasses < 1) throw new Error("maxPasses must be an integer >= 1");
  if (!Number.isInteger(settings.maxEvaluationsPerSeed) || settings.maxEvaluationsPerSeed < 1) {
    throw new Error("maxEvaluationsPerSeed must be an integer >= 1");
  }
  if (settings.maxYearShare !== null && !(settings.maxYearShare > 0 && settings.maxYearShare <= 1)) {
    throw new Error("maxYearShare must be null or a fraction in (0, 1]");
  }
  if (settings.tmiCeiling !== null && !(settings.tmiCeiling > 0 && settings.tmiCeiling < 1)) {
    throw new Error("tmiCeiling must be null or a rate in (0, 1)");
  }
  return settings;
}

// W under an arbitrary r from the shared rows (§5.5: zero simulatePlan calls).
function wUnderProfile(
  entry: { rows: readonly YearPlanResult[]; candidate: Candidate },
  r: number,
  E: number,
  lots: readonly EngineLot[],
  params: OptimizeInput["params"],
  ctx: ClientContext,
  terminalValuation: TerminalValuation,
): number {
  const cash = wMetric(entry.rows.map(netOf), r, E);
  if (terminalValuation !== "grossResidual") return cash;
  return cash + residualsOf(lots, entry.candidate.tranches, params, ctx, E).residualSellableValueAtE;
}

// The sellable-qualified vest value V (§3.4, F-2/R-21): the basis of the euro steps (cappedShares).
// Reading documented: qualified RSU only (dossier + refresh), valued at the lot's vest price; restricted to
// lots sellable by 31 December E — the same sellable-by-E basis §3.4 gives the palier — and to shares
// still held at the session day.
function r21Boundary(lots: readonly EngineLot[], params: OptimizeInput["params"], maxYearShare: number | null, E: number): R21Boundary {
  const yearEnd = `${E}-12-31`;
  let v = 0;
  for (const entry of lots) {
    const lot = entry.lot;
    if (!isQualifiedRsuLot(lot)) continue;
    if (lot.kind !== "RSU") continue;
    if (lot.availableFromDate > yearEnd) continue;
    v += (lot.shares - lot.soldShares) * lot.vestPricePerShare;
  }
  if (maxYearShare === null) return { v, threshold: null, palierInert: false };
  const threshold = (1.5 * params.targetAnnualAcquisitionGain) / maxYearShare;
  return { v, threshold, palierInert: v > threshold };
}

const yearOfSale = (iso: string): number => Number(iso.slice(0, 4));

// The engine's span end (§3.1): one year after the last acquisition, plan sale or scoring liquidation.
// The composed lots include the refresh tranches, so a refresh event can extend the span past E+2.
function spanEndOf(candidate: Candidate, scoringSales: readonly { saleDate: string }[], lots: readonly EngineLot[], start: number): number {
  const years = [start, ...lots.map((entry) => acquisitionYear(entry.lot)), ...candidate.tranches.map((tranche) => tranche.year), ...scoringSales.map((sale) => yearOfSale(sale.saleDate))];
  return years.reduce((last, year) => Math.max(last, year), start) + 1;
}

// P1 comparability (§3.1, H53): the household's other income alone gives CEHR 0 on every row of
// [start, E+2]. Observable only on rows the s0 baseline computes that carry no event: a row is
// unusable when a sale or an acquisition falls in it or the previous year (its CEHR entangles the
// other-income CEHR with the event's own CEHR — no separable read, §6.4). Rows beyond the s0 span
// do not exist. Acquisition rows are also skipped: they sit inside every candidate's span (all
// candidates share the acquisition events), so they can never be absent from one and comparable-threatening.
function p1FailureYearOf(rows: readonly YearPlanResult[], eventYears: ReadonlySet<number>, start: number, end: number): number | null {
  for (const row of rows) {
    if (row.year < start || row.year > end) continue;
    if (eventYears.has(row.year) || eventYears.has(row.year - 1)) continue;
    if (row.result.cehr > 0.005) return row.year;
  }
  return null;
}

const p1LabelOf = (year: number): string => `métrique non comparable : CEHR des autres revenus, année ${year}`;

interface PoolEntry {
  origin: Candidate["origin"];
  candidate: Candidate;
  rows: readonly YearPlanResult[];
  insertOrder: number;
  feasible: boolean;
  violation: FilterViolation | null;
  conversion: number;
  residualShares: number;
  residualValueAtE: number;
  deconcentration: number;
  unsellableShares: number;
  spanEnd: number;
  palierBindingYears: readonly number[];
  freshSharesSoldByYear: readonly { year: number; shares: number }[];
  tmiMax: number | null;
}

const originRank = (origin: Candidate["origin"]): number =>
  origin === "search-S0" || origin === "search-S1" ? 0 : RUNWAY_ORDER.indexOf(origin as Strategy) + 1;

function ranked(entry: PoolEntry, w: number): RankedCandidate {
  const violation = entry.violation;
  return {
    origin: entry.origin,
    candidate: entry.candidate,
    w,
    feasible: violation === null,
    violation,
    label: violation === null ? null : violationLabel(violation),
    conversion: entry.conversion,
    residualShares: entry.residualShares,
    residualValueAtE: entry.residualValueAtE,
    deconcentration: entry.deconcentration,
    unsellableShares: entry.unsellableShares,
    rows: entry.rows,
    spanEnd: entry.spanEnd,
    palierBindingYears: entry.palierBindingYears,
    freshSharesSoldByYear: entry.freshSharesSoldByYear,
    tmiMax: entry.tmiMax,
  };
}

function sortPool(scored: { entry: PoolEntry; ranked: RankedCandidate }[]): void {
  scored.sort((a, b) => {
    const feasA = a.entry.feasible ? 0 : 1;
    const feasB = b.entry.feasible ? 0 : 1;
    if (feasA !== feasB) return feasA - feasB;
    if (b.ranked.w !== a.ranked.w) return b.ranked.w - a.ranked.w;
    const rankA = originRank(a.entry.origin);
    const rankB = originRank(b.entry.origin);
    if (rankA !== rankB) return rankA - rankB;
    return a.entry.insertOrder - b.entry.insertOrder;
  });
}

// Pool construction from a candidate evaluation (feasibility computed once per vector, shared by the
// three profiles because the filters are r-independent, §5.5).
function poolEntryOf(candidate: Candidate, evaluation: CandidateEvaluation, violation: FilterViolation | null, ctx: RunContext): PoolEntry {
  const { filterCfg, all, start, E } = ctx;
  return {
    origin: candidate.origin,
    candidate,
    rows: evaluation.rows,
    insertOrder: 0,
    feasible: violation === null,
    violation,
    conversion: evaluation.conversion,
    residualShares: evaluation.residualShares,
    residualValueAtE: evaluation.residualValueAtE,
    deconcentration: evaluation.deconcentration,
    unsellableShares: evaluation.unsellableShares,
    spanEnd: spanEndOf(candidate, evaluation.scoringSales, all, start),
    palierBindingYears: palierBindingYearsOf(candidate.tranches, all, filterCfg.maxYearShare, start, E),
    freshSharesSoldByYear: freshSharesSoldByYearOf(candidate.tranches, all, start, E),
    tmiMax: maxTmiOf(evaluation.rows, filterCfg),
  };
}

interface FatalShape {
  start: number;
  E: number;
  settings: ResolvedSettings;
  r21: R21Boundary;
  evaluationsTotal: number;
}

function fatalResult(shape: FatalShape, message: string): OptimizeResult {
  return {
    status: "fatal",
    message,
    start: shape.start,
    E: shape.E,
    settings: shape.settings,
    seeds: { s0Violation: null, s1Built: false },
    p1FailureYear: null,
    r21: shape.r21,
    runwayErrors: {},
    profiles: [],
    evaluationsTotal: shape.evaluationsTotal,
    refresh: EMPTY_REFRESH,
  };
}

// The composed run: refresh once, the lot list, the R-21 boundary, the shared basis and filter config.
interface RunContext {
  input: OptimizeInput;
  start: number;
  E: number;
  settings: ResolvedSettings;
  r21: R21Boundary;
  all: EngineLot[];
  perTypeLots: EngineLot[];
  basis: SearchBasis;
  filterCfg: FilterConfig;
  refresh: RefreshReport;
  feasible: (candidate: Candidate, evaluation: CandidateEvaluation) => boolean;
  budget: { value: number };
}

function composeRun(input: OptimizeInput, start: number, E: number, settings: ResolvedSettings): RunContext {
  const refresh = refreshLots(input.cadence, input.params, input.ctx);
  const all = [...input.lots, ...refresh.lots];
  const perTypeLots = perTypeLotsOf(all);
  const r21 = r21Boundary(all, input.params, settings.maxYearShare, E);
  const basis: SearchBasis = {
    lots: all,
    params: input.params,
    rules: input.rules,
    ctx: input.ctx,
    resolve: input.resolve,
    terminalValuation: settings.terminalValuation,
  };
  const filterCfg: FilterConfig = {
    start,
    E,
    avoidCehr: settings.avoidCehr,
    tmiCeiling: settings.tmiCeiling,
    maxYearShare: settings.maxYearShare,
    rules: input.rules,
    ctx: input.ctx,
    lots: all,
  };
  const feasible = (candidate: Candidate, evaluation: CandidateEvaluation): boolean =>
    filterViolation(evaluation, candidate, filterCfg) === null;
  const refreshReport: RefreshReport = {
    modelledGrants: refresh.modelledGrants,
    grantsRoundedToZero: refresh.grantsRoundedToZero,
    unmodelledGrantsFrom: refresh.unmodelledGrantsFrom,
  };
  return { input, start, E, settings, r21, all, perTypeLots, basis, filterCfg, refresh: refreshReport, feasible, budget: { value: 0 } };
}

function evaluateInRun(ctx: RunContext, candidate: Candidate, r: number): CandidateEvaluation {
  ctx.budget.value++;
  return evaluateCandidate({
    lots: ctx.all,
    params: ctx.input.params,
    ctx: ctx.input.ctx,
    resolve: ctx.input.resolve,
    candidate,
    r,
    terminalValuation: ctx.settings.terminalValuation,
  });
}

type SeedOutcome =
  | { ok: false; fatal: string }
  | {
      ok: true;
      s0: Candidate;
      s0Eval: CandidateEvaluation;
      s0Violation: FilterViolation | null;
      s1: Candidate | null;
      p1FailureYear: number | null;
    };

// S0 once per run: the no-sale seed. A throw here is global (F1, F-8). S1 once per run: the largest
// uniform pace in paceSteps (descending, ALL excluded) passing the active filters. The P1 check reads
// the s0 baseline's rows on rows that carry no event (§3.1, H53).
function buildSeeds(ctx: RunContext): SeedOutcome {
  const { start, E, settings, basis, filterCfg, all } = ctx;
  const years = Array.from({ length: E - start + 1 }, (_unused, index) => start + index);
  const nullPerType = new Map<string, null>(ctx.perTypeLots.map((entry) => [entry.lot.id, null]));
  const noSale = new Map<number, number>(years.map((year) => [year, 0]));
  // The build itself goes through buildSchedule, whose throws are unclassified: keep both inside
  // the try so a seed-construction throw is the F1 global result, never an escaping exception (§9.1 F1(b)).
  let s0: Candidate;
  let s0Eval: CandidateEvaluation;
  try {
    s0 = buildCandidate(basis, new Map(noSale), new Map(nullPerType), settings.maxYearShare, "search-S0");
    s0Eval = evaluateInRun(ctx, s0, 0);
  } catch (error) {
    return { ok: false, fatal: messageOf(error) };
  }
  const s0Violation = filterViolation(s0Eval, s0, filterCfg);
  let s1: Candidate | null = null;
  if (s0Violation === null) {
    for (const step of [...settings.paceSteps].sort((a, b) => b - a)) {
      let candidate: Candidate;
      try {
        candidate = buildCandidate(basis, new Map(years.map((year) => [year, step])), new Map(nullPerType), settings.maxYearShare, "search-S1");
        const evaluation = evaluateInRun(ctx, candidate, 0);
        if (filterViolation(evaluation, candidate, filterCfg) === null) {
          s1 = candidate;
          break;
        }
      } catch (error) {
        return { ok: false, fatal: messageOf(error) };
      }
    }
  }
  const eventYears = new Set<number>();
  for (const entry of all) eventYears.add(acquisitionYear(entry.lot));
  for (const sale of s0Eval.scoringSales) eventYears.add(yearOfSale(sale.saleDate));
  const p1FailureYear = p1FailureYearOf(s0Eval.rows, eventYears, start, E + 2);
  return { ok: true, s0, s0Eval, s0Violation, s1, p1FailureYear };
}

interface RunwayOutcome {
  runwayEntries: PoolEntry[];
  runwayErrors: Partial<Record<Strategy, string>>;
}

// The three Runway strategies, scored by the same path as any candidate (§3.2, OPT-15). A failure here is
// carried as a per-candidate error and excluded from the ranking (B5-consistent reading; §6.1 stays open).
function scoreRunway(ctx: RunContext): RunwayOutcome {
  const { input, all, filterCfg } = ctx;
  const runwayErrors: Partial<Record<Strategy, string>> = {};
  const runwayEntries: PoolEntry[] = [];
  for (const strategy of RUNWAY_ORDER) {
    try {
      const calendar = buildSchedule(all, input.params, input.rules, input.ctx, strategy);
      const candidate: Candidate = { paceByYear: new Map(), perTypeSaleDate: new Map(), tranches: calendar.tranches, origin: strategy };
      const evaluation = evaluateInRun(ctx, candidate, 0);
      const violation = filterViolation(evaluation, candidate, filterCfg);
      runwayEntries.push(poolEntryOf(candidate, evaluation, violation, ctx));
    } catch (error) {
      runwayErrors[strategy] = messageOf(error);
    }
  }
  return { runwayEntries, runwayErrors };
}

// Phase 1: per profile, a descent from each seed with the profile's own budget. A mid-search throw is
// F2 for that profile only; the other profiles compute (§9.1, DV-2).
type OkSeed = Extract<SeedOutcome, { ok: true }>;

const profileYield = (input: OptimizeInput, id: ProfileId): number =>
  id === "secure" ? input.ctx.yields.securePct : id === "medium" ? input.ctx.yields.mediumPct : input.ctx.yields.riskyPct;

function blankProfile(id: ProfileId, r: number, seeds: OkSeed): ProfileResult {
  const p1FailureYear = seeds.p1FailureYear;
  const noFeasibleSeed = seeds.s0Violation !== null;
  return {
    id,
    r,
    status: "ok",
    f2Message: null,
    f3Rule: noFeasibleSeed ? seeds.s0Violation?.rule ?? null : null,
    f4: [],
    p1FailureYear,
    p1Label: p1FailureYear === null ? null : p1LabelOf(p1FailureYear),
    ownFinals: { S0: null, S1: null },
    candidates: [],
    reportedBest: null,
  };
}

function descendSeed(ctx: RunContext, start: Candidate, r: number, seed: "S0" | "S1", finals: PoolEntry[], base: ProfileResult): ProfileFinalResult {
  const { settings, feasible, filterCfg, basis, perTypeLots } = ctx;
  // The evaluations spent before a mid-search throw still count against the run budget (F2 accounting).
  let spent = 0;
  let result: ReturnType<typeof descendFrom>;
  try {
    result = descendFrom({
      basis,
      grid: gridSteps(settings.paceSteps, settings.maxYearShare),
      perTypeLots,
      start,
      r,
      maxPasses: settings.maxPasses,
      maxEvaluationsPerSeed: settings.maxEvaluationsPerSeed,
      isFeasible: feasible,
      maxYearShare: settings.maxYearShare,
      onEvaluation: () => {
        spent += 1;
      },
    });
  } finally {
    ctx.budget.value += spent;
  }
  const violation = filterViolation(result.evaluation, result.candidate, filterCfg);
  finals.push(poolEntryOf(result.candidate, result.evaluation, violation, ctx));
  if (result.stopReason === "budget") base.f4.push(seed);
  return {
    seed,
    stopReason: result.stopReason,
    evaluations: result.evaluations,
    passes: result.passes,
    candidate: result.candidate,
    w: result.evaluation.w,
    seedW: result.seedW,
  };
}

function searchProfile(ctx: RunContext, id: ProfileId, seeds: OkSeed, finals: PoolEntry[]): ProfileResult {
  const r = profileYield(ctx.input, id);
  const base = blankProfile(id, r, seeds);
  if (seeds.s0Violation !== null) {
    base.status = "f3";
    return base;
  }
  for (const plan of [{ seed: "S0" as const, start: seeds.s0 }, { seed: "S1" as const, start: seeds.s1 }]) {
    if (plan.start === null) continue;
    try {
      base.ownFinals[plan.seed] = descendSeed(ctx, plan.start, r, plan.seed, finals, base);
    } catch (error) {
      base.status = "f2";
      base.f2Message = messageOf(error);
      break;
    }
  }
  return base;
}

function searchProfiles(ctx: RunContext, seeds: OkSeed): { profiles: ProfileResult[]; finals: PoolEntry[] } {
  const profiles: ProfileResult[] = [];
  const finals: PoolEntry[] = [];
  for (const id of PROFILE_ORDER) profiles.push(searchProfile(ctx, id, seeds, finals));
  return { profiles, finals };
}

// Phase 2: cross-scoring (§5.5). The pool is the six seed-search finals plus the three Runway candidates;
// each profile re-weights every pool vector's rows under its own r (zero simulatePlan calls).
function crossScore(ctx: RunContext, profiles: ProfileResult[], finals: PoolEntry[], runwayEntries: PoolEntry[]): void {
  const { E, settings, all, input } = ctx;
  const pool = [...finals, ...runwayEntries];
  pool.forEach((entry, index) => {
    entry.insertOrder = index;
  });
  for (const profile of profiles) {
    const scored = pool.map((entry) => ({
      entry,
      ranked: ranked(entry, wUnderProfile(entry, profile.r, E, all, input.params, input.ctx, settings.terminalValuation)),
    }));
    sortPool(scored);
    profile.candidates = scored.map(({ ranked: item }) => item);
    const comparable = profile.status === "ok" && profile.p1FailureYear === null;
    profile.reportedBest = comparable ? profile.candidates.find((item) => item.feasible) ?? null : null;
  }
}

// The run (§5.2-5.5). Fatal (F1) outcomes return before any ranking; everything else computes.
export function optimize(input: OptimizeInput): OptimizeResult {
  const defaults = optimizerDefaultsOf(input.rules);
  const settings = resolveSettings(input, defaults);
  const start = sessionYear(input.params);
  const E = start + input.params.horizonYears - 1;
  // F1 gate: session parameters, the target against the rules, the EUR views (§9.1 (a)).
  const fatal = fatalMessage(input.lots, input.params, input.rules, input.ctx);
  if (fatal !== null) return fatalResult({ start, E, settings, r21: EMPTY_R21, evaluationsTotal: 0 }, fatal);
  let ctx: RunContext;
  try {
    ctx = composeRun(input, start, E, settings);
  } catch (error) {
    return fatalResult({ start, E, settings, r21: EMPTY_R21, evaluationsTotal: 0 }, messageOf(error));
  }
  const seeds = buildSeeds(ctx);
  if (!seeds.ok) {
    return fatalResult({ start, E, settings, r21: ctx.r21, evaluationsTotal: ctx.budget.value }, seeds.fatal);
  }
  const runway = scoreRunway(ctx);
  const { profiles, finals } = searchProfiles(ctx, seeds);
  crossScore(ctx, profiles, finals, runway.runwayEntries);
  return {
    status: "ok",
    message: null,
    start,
    E,
    settings,
    seeds: { s0Violation: seeds.s0Violation, s1Built: seeds.s1 !== null },
    p1FailureYear: seeds.p1FailureYear,
    r21: ctx.r21,
    runwayErrors: runway.runwayErrors,
    profiles,
    evaluationsTotal: ctx.budget.value,
    refresh: ctx.refresh,
  };
}
