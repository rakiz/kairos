import { describe, expect, it } from "vitest";
import { CENTIME, ESPP_BASE, RULES, resolve } from "../engine/fixtures";
import { runwayDefaultsOf } from "../config/resolveRules";
import type { EngineLot, SaleTranche } from "../runway/types";
import { buildSchedule } from "../runway/schedule";
import { dossierEspp, dossierRsu, rwCtx, rwParams } from "../runway/__fixtures__/rwFixtures";
import { optimize } from "./optimize";
import type { Candidate } from "./types";
import {
  buildCandidate,
  descendFrom,
  filterViolation,
  gridSteps,
  guardrailViolation,
  palierViolation,
  perTypeCandidateDates,
  perTypeLotsOf,
  violationLabel,
  W_TOLERANCE,
  type FilterConfig,
  type PaceStep,
  type SearchBasis,
} from "./search";
import { evaluateCandidate } from "./objective";

const START = 2026;
const E = 2035;
const CADENCE = runwayDefaultsOf(RULES).refreshCadence;

const F_PAL = dossierRsu({
  id: "F-PAL", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200,
  availableFromDate: "2026-01-01", grantDate: "2023-03-01", vestDate: "2024-03-01",
});
const RW1 = dossierRsu({
  id: "RW1", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200,
  availableFromDate: "2026-01-01", vestDate: "2026-03-01",
});
const FRESH = dossierRsu({
  id: "FRESH", shares: 100, vestPricePerShare: 200, currentPricePerShare: 200,
  availableFromDate: "2027-06-01", grantDate: "2026-03-01", vestDate: "2027-03-01",
});

const tranche = (lotId: string, year: number, shares: number): SaleTranche => ({
  lotId, label: lotId, year, saleDate: `${year}-07-01`, shares, fractionOfHeld: 1, reason: "optimized",
});

const params = () => rwParams();
const basisOf = (lots: readonly ReturnType<typeof dossierRsu>[], ctxOverrides = {}, paramsOverride = {}): SearchBasis => ({
  lots,
  params: rwParams(paramsOverride),
  rules: RULES,
  ctx: rwCtx(ctxOverrides),
  resolve,
  terminalValuation: "netLiquidation",
});
const filterCfgOf = (lots: readonly ReturnType<typeof dossierEspp | typeof dossierRsu>[], overrides: Partial<FilterConfig> = {}): FilterConfig => ({
  start: START,
  E,
  avoidCehr: true,
  tmiCeiling: null,
  maxYearShare: 0.25,
  rules: RULES,
  ctx: rwCtx(),
  lots,
  ...overrides,
});

describe("gridSteps (§4.1, F-2)", () => {
  it("is paceSteps ∪ {palier, all} with defaults, 9 values; palier omitted when maxYearShare is null", () => {
    expect(gridSteps([0, 0.25, 0.5, 0.75, 1, 1.25, 1.5], 0.25)).toEqual([0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, "palier", "all"]);
    expect(gridSteps([0, 0.25, 0.5, 0.75, 1, 1.25, 1.5], null)).toEqual([0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, "all"]);
  });

  it("rejects an empty or invalid grid (R5)", () => {
    expect(() => gridSteps([], null)).toThrow();
    expect(() => gridSteps([Number.NaN], null)).toThrow();
  });
});

describe("perTypeCandidateDates (§4.2, OPT-9c clamp)", () => {
  it("a lot sellable before the session yields no date before the session year", () => {
    const espp = dossierEspp({
      ...ESPP_BASE, id: "OLD", shares: 100, availableFromDate: "2025-11-30",
      purchaseDate: "2025-11-30", purchasePricePerShare: 80, marketValueAtPurchasePerShare: 100,
    });
    const dates = perTypeCandidateDates(espp.lot, params(), E, 2);
    expect(dates.every((date) => date === null || yearOfClamped(date) >= START)).toBe(true);
    expect(dates[dates.length - 1]).toBe(null);
  });

  it("includes firstDayAfter(availableFromDate, riskLossHoldingYears) when its year is in range", () => {
    const espp = dossierEspp({ ...ESPP_BASE, id: "X", shares: 10, availableFromDate: "2026-03-01", purchaseDate: "2026-03-01" });
    const dates = perTypeCandidateDates(espp.lot, params(), E, 2);
    // Sellable 2026-03-01, 2 years ⇒ anniversary 2028-03-01, first day after 2028-03-02.
    expect(dates).toContain("2028-03-02");
  });

  it("deduplicates a boundary falling exactly on a floor date", () => {
    const espp = dossierEspp({ ...ESPP_BASE, id: "Y", shares: 10, availableFromDate: "2026-12-31", purchaseDate: "2026-12-31" });
    const dates = perTypeCandidateDates(espp.lot, params(), E, 2);
    const occurrences = dates.filter((date) => date === "2029-01-01").length;
    expect(occurrences).toBe(1);
  });
});

const yearOfClamped = (iso: string): number => Number(iso.slice(0, 4));
const horizonOf = (count: number): number[] => Array.from({ length: count }, (_unused, index) => START + index);

describe("palierViolation (OPT-4, rolling basis, D-4)", () => {
  it("500 sh in 2026 then 375 sh in 2027 is feasible; 1 500 sh in 2026 is not", () => {
    expect(palierViolation([tranche("F-PAL", 2026, 500), tranche("F-PAL", 2027, 375)], [F_PAL], 0.25, START, E)).toBeNull();
    expect(palierViolation([tranche("F-PAL", 2026, 1500)], [F_PAL], 0.25, START, E)).toEqual({ rule: "palier", year: 2026 });
  });

  it("376 sh of the pre-existing lot in 2027 after 500 sh sold in 2026 is not", () => {
    expect(palierViolation([tranche("F-PAL", 2026, 500), tranche("F-PAL", 2027, 376)], [F_PAL], 0.25, START, E)).toEqual({ rule: "palier", year: 2027 });
    expect(palierViolation([tranche("F-PAL", 2026, 500), tranche("F-PAL", 2027, 375)], [F_PAL], 0.25, START, E)).toBeNull();
  });

  it("a fresh lot acquired and sold in 2027 is in neither S_2027 nor the 2027 numerator (F-3)", () => {
    const lots = [F_PAL, FRESH];
    expect(palierViolation([tranche("F-PAL", 2026, 500), tranche("F-PAL", 2027, 375), tranche("FRESH", 2027, 100)], lots, 0.25, START, E)).toBeNull();
    expect(palierViolation([tranche("F-PAL", 2026, 500), tranche("F-PAL", 2027, 376), tranche("FRESH", 2027, 100)], lots, 0.25, START, E)).toEqual({ rule: "palier", year: 2027 });
  });

  it("PALIER step sells exactly floor(m·S_y): 500 in 2026, 375 in 2027", () => {
    const plan = { paceByYear: new Map<number, number | "palier">([[2026, "palier"], [2027, "palier"]]), perTypeSaleDate: new Map(), maxYearShare: 0.25 };
    const calendar = buildSchedule([F_PAL], params(), RULES, rwCtx(), "regular", plan);
    const byYear = new Map(calendar.tranches.map((t) => [t.year, t.shares]));
    expect(byYear.get(2026)).toBeCloseTo(500, 6);
    expect(byYear.get(2027)).toBeCloseTo(375, 6);
  });
});

describe("guardrailViolation (OPT-11)", () => {
  it("flags the CEHR-carrying row with its year and label", () => {
    const basis = basisOf([RW1]);
    const paces = new Map<number, number | "all">([[2026, "all"]]);
    const candidate = buildCandidate(basis, paces, new Map(), null, "search-S1");
    const evaluation = evaluateCandidate({ lots: basis.lots, params: basis.params, ctx: basis.ctx, resolve, candidate, r: 0.05, terminalValuation: "netLiquidation" });
    const violation = guardrailViolation(evaluation.rows, filterCfgOf([RW1], { maxYearShare: null }));
    expect(violation).toEqual({ rule: "CEHR", year: 2026 });
    expect(violationLabel(violation!)).toBe("hors garde-fous : CEHR, première année 2026");
  });

  it("flags a TMI above the ceiling (bracket rate 0.41) on the 2026 row", () => {
    const basis = basisOf([RW1]);
    const paces = new Map<number, number>([[2026, 1]]);
    const candidate = buildCandidate(basis, paces, new Map(), null, "search-S1");
    const evaluation = evaluateCandidate({ lots: basis.lots, params: basis.params, ctx: basis.ctx, resolve, candidate, r: 0.05, terminalValuation: "netLiquidation" });
    const violation = guardrailViolation(evaluation.rows, filterCfgOf([RW1], { avoidCehr: false, maxYearShare: null, tmiCeiling: 0.41 }));
    expect(violation).toEqual({ rule: "TMI", year: 2026 });
    expect(violationLabel(violation!)).toBe("hors garde-fous : TMI, première année 2026");
  });

  it("returns null when the CEHR guardrail is off and no ceiling binds", () => {
    const basis = basisOf([RW1]);
    const paces = new Map<number, number>([[2026, 1]]);
    const candidate = buildCandidate(basis, paces, new Map(), null, "search-S1");
    const evaluation = evaluateCandidate({ lots: basis.lots, params: basis.params, ctx: basis.ctx, resolve, candidate, r: 0.05, terminalValuation: "netLiquidation" });
    expect(guardrailViolation(evaluation.rows, filterCfgOf([RW1], { avoidCehr: false, maxYearShare: null }))).toBeNull();
  });
});

describe("filterViolation (earliest year, rule tie-break)", () => {
  it("prefers the earliest year, then CEHR before TMI", () => {
    const basis = basisOf([RW1]);
    const paces = new Map<number, number>([[2026, 1.5]]);
    const candidate = buildCandidate(basis, paces, new Map(), null, "search-S1");
    const evaluation = evaluateCandidate({ lots: basis.lots, params: basis.params, ctx: basis.ctx, resolve, candidate, r: 0.05, terminalValuation: "netLiquidation" });
    const both = filterViolation(evaluation, candidate, filterCfgOf([RW1], { avoidCehr: true, tmiCeiling: 0.11, maxYearShare: null }));
    expect(both?.rule).toBe("CEHR");
    expect(both?.year).toBe(2026);
  });
});

describe("descendFrom (§5.3, OPT-8)", () => {
  const paces0 = (origin: Candidate["origin"]): Candidate => {
    const basis = basisOf([RW1]);
    return buildCandidate(basis, new Map(yearsOf().map((year) => [year, 0])), new Map(), null, origin);
  };
  const yearsOf = (): number[] => Array.from({ length: E - START + 1 }, (_unused, index) => START + index);

  it("each accepted move strictly increases W (trace) and the result is >= the seed W", () => {
    const basis = basisOf([RW1]);
    const seed = paces0("search-S0");
    const moves: [number, number][] = [];
    const result = descendFrom({
      basis,
      grid: gridSteps([0, 0.25, 0.5, 0.75, 1, 1.25, 1.5], null),
      perTypeLots: [],
      start: seed,
      r: 0.05,
      maxPasses: 4,
      maxEvaluationsPerSeed: 1536,
      isFeasible: () => true,
      maxYearShare: null,
      onMove: (fromW, toW) => moves.push([fromW, toW]),
    });
    for (const [fromW, toW] of moves) expect(toW).toBeGreaterThan(fromW + 0.005);
    expect(result.evaluation.w).toBeGreaterThanOrEqual(result.seedW);
    expect(moves.length).toBeGreaterThan(0);
    expect(["converged", "passes"]).toContain(result.stopReason);
  });

  it("the budget stop keeps the best-so-far and reports evaluations <= budget (OPT-7 at search level)", () => {
    const basis = basisOf([RW1]);
    const result = descendFrom({
      basis,
      grid: gridSteps([0, 0.25, 0.5, 0.75, 1, 1.25, 1.5], null),
      perTypeLots: [],
      start: paces0("search-S0"),
      r: 0.05,
      maxPasses: 4,
      maxEvaluationsPerSeed: 5,
      isFeasible: () => true,
      maxYearShare: null,
    });
    expect(result.stopReason).toBe("budget");
    expect(result.evaluations).toBeLessThanOrEqual(5);
    expect(result.evaluation.w).toBeGreaterThanOrEqual(result.seedW);
  });

  it("skips infeasible alternatives when choosing moves", () => {
    const basis = basisOf([RW1]);
    const result = descendFrom({
      basis,
      grid: gridSteps([0, 1.5], null),
      perTypeLots: [],
      start: paces0("search-S0"),
      r: 0.05,
      maxPasses: 2,
      maxEvaluationsPerSeed: 1536,
      // Everything with a nonzero pace is "infeasible" for this predicate: only pace 0 may hold.
      isFeasible: (candidate) => [...candidate.paceByYear.values()].every((pace) => pace === 0),
      maxYearShare: null,
    });
    expect([...result.candidate.paceByYear.values()].every((pace) => pace === 0)).toBe(true);
  });
});

describe("descendFrom with per-type coordinates (§4.2, §5.3, D-5)", () => {
  const esppOf = (id: string, shares: number, availableFromDate: string): EngineLot =>
    dossierEspp({
      ...ESPP_BASE, id, shares, availableFromDate, purchaseDate: availableFromDate,
      purchasePricePerShare: 80, marketValueAtPurchasePerShare: 100,
    });
  const perTypeBasis = (lots: readonly EngineLot[]): SearchBasis => ({
    lots, params: rwParams({ horizonYears: 5, waitYears: 2 }), rules: RULES,
    ctx: rwCtx({ esppExcludedFromGrossIncome: true }), resolve, terminalValuation: "netLiquidation",
  });
  // The isFeasible hook sees every evaluated alternative, which is the only trace of a REJECTED coordinate.
  const walk = (basis: SearchBasis, perType: readonly EngineLot[]) => {
    const seed = buildCandidate(
      basis, new Map(horizonOf(5).map((year) => [year, 0])),
      new Map(perType.map((entry) => [entry.lot.id, null])), null, "search-S0",
    );
    const seen: string[][] = [];
    const datesSeen: (string | null)[] = [];
    const moves: [number, number][] = [];
    const result = descendFrom({
      basis, grid: gridSteps([0, 1], null), perTypeLots: perType, start: seed,
      r: 0.05, maxPasses: 2, maxEvaluationsPerSeed: 500, maxYearShare: null,
      isFeasible: (candidate) => {
        seen.push([
          ...[...candidate.paceByYear].filter(([, pace]) => pace !== 0).map(([year, pace]) => `pace:${year}:${String(pace)}`),
          ...[...candidate.perTypeSaleDate].filter(([, date]) => date !== null).map(([id, date]) => `perType:${id}:${date}`),
        ]);
        datesSeen.push(...candidate.perTypeSaleDate.values());
        return true;
      },
      onMove: (fromW, toW) => moves.push([fromW, toW]),
    });
    return { seed, seen, datesSeen, moves, result };
  };

  it("an accepted per-type move is traced by onMove and the plan carries the mapped date", () => {
    const lots = [esppOf("E0", 100, "2026-06-01"), esppOf("E1", 100, "2026-06-01")];
    const { moves, result } = walk(perTypeBasis(lots), perTypeLotsOf(lots));
    expect(moves.length).toBeGreaterThan(0);
    for (const [fromW, toW] of moves) expect(toW).toBeGreaterThan(fromW + W_TOLERANCE);
    expect(result.candidate.perTypeSaleDate.get("E0")).toBe("2026-11-30");
    expect(result.candidate.perTypeSaleDate.get("E1")).toBe("2026-11-30");
    expect(result.candidate.tranches.some((tranche) => tranche.lotId === "E0" && tranche.saleDate === "2026-11-30")).toBe(true);
  });

  it("C_L clamp: a lot sellable before the session generates no date before 2026, in the descent too", () => {
    const old = esppOf("OLD", 100, "2025-11-30");
    const basis = perTypeBasis([old]);
    const dates = perTypeCandidateDates(old.lot, basis.params, 2030, 2);
    expect(dates.every((date) => date === null || yearOfClamped(date) >= START)).toBe(true);
    expect(dates).toContain("2027-12-01"); // the in-range firstDayAfter boundary survives the clamp
    const { datesSeen } = walk(basis, [old]);
    expect(datesSeen.filter((date) => date !== null).every((date) => yearOfClamped(date!) >= START)).toBe(true);
  });

  it("D-5: a per-type whole-lot sale counts in the year's palier numerator", () => {
    const old = esppOf("OLD", 200, "2024-06-01");
    const basis = perTypeBasis([F_PAL, old]);
    // CEHR off: this test isolates the palier numerator, not an unrelated other-income CEHR row.
    const cfg = (): FilterConfig => filterCfgOf([F_PAL, old], { avoidCehr: false });
    const candidateOf = (sellPerType: boolean) =>
      buildCandidate(basis, new Map([[START, 0.25]]), new Map([[old.lot.id, sellPerType ? "2026-11-30" : null]]), 0.25, "search-S1");
    const evalOf = (candidate: Candidate) => evaluateCandidate({ ...basis, candidate, r: 0.05 });
    const alone = candidateOf(false);
    expect(filterViolation(evalOf(alone), alone, cfg())).toBeNull();
    const withPerType = candidateOf(true);
    const violation = filterViolation(evalOf(withPerType), withPerType, cfg());
    expect(violation).toEqual({ rule: "palier", year: 2026 });
    expect(violationLabel(violation!)).toBe("hors palier : année 2026");
  });

  it("coordinate order: pace years ascending first, then per-type lots by id", () => {
    const lots = [esppOf("E1", 100, "2026-06-01"), esppOf("E0", 100, "2026-06-01")];
    const sorted = perTypeLotsOf(lots);
    expect(sorted.map((entry) => entry.lot.id)).toEqual(["E0", "E1"]);
    const { seen } = walk(perTypeBasis(lots), sorted);
    const expectedPaceTags = horizonOf(5).flatMap((year) => [`pace:${year}:1`, `pace:${year}:all`]);
    expect(seen.slice(0, 10)).toEqual(expectedPaceTags.map((tag) => [tag]));
    // The E1 alternatives carry the already-accepted E0 date too, so match within each tag's entries.
    expect(seen.slice(10, 16).every((tag) => tag.some((entry) => entry.startsWith("perType:E0:")) && !tag.some((entry) => entry.startsWith("perType:E1:")))).toBe(true);
    expect(seen.slice(16, 22).every((tag) => tag.some((entry) => entry.startsWith("perType:E1:")) && !tag.some((entry) => entry.startsWith("pace:")))).toBe(true);
  });
});

describe("S1 seed selection (§5.2, descending uniform pace)", () => {
  it("largest uniform pace fails, a smaller one is chosen, and higher steps are tried first (trace)", () => {
    const params = rwParams({ targetAnnualAcquisitionGain: 100_000 });
    const chosen = optimize({ lots: [RW1], params, rules: RULES, ctx: rwCtx(), resolve, cadence: CADENCE, maxEvaluationsPerSeed: 1, maxPasses: 1 });
    expect(chosen.status).toBe("ok");
    // 1 S0 + 6 S1 steps + 6 seeded descents + 3 Runway: each rejected step costs exactly one evaluation.
    expect(chosen.evaluationsTotal).toBe(16);
    const seed = chosen.profiles[0].ownFinals.S1!.candidate;
    expect([...new Set(seed.paceByYear.values())]).toEqual([0.25]);

    const basis = basisOf([RW1], {}, { targetAnnualAcquisitionGain: 100_000 });
    const cfg = filterCfgOf([RW1], { maxYearShare: 0.25 });
    const uniform = (pace: number) => buildCandidate(basis, new Map(horizonOf(10).map((year) => [year, pace])), new Map(), 0.25, "search-S1");
    for (const [pace, feasible] of [[1.5, false], [0.25, true]] as const) {
      const candidate = uniform(pace);
      expect(filterViolation(evaluateCandidate({ ...basis, candidate, r: 0.03 }), candidate, cfg) === null).toBe(feasible);
    }

    const tried: { pace: number | string | undefined; feasible: boolean; w: number }[] = [];
    const moves: [number, number][] = [];
    const grid: PaceStep[] = [1.5, 1.25, 1, 0.75, 0.5, 0.25, 0, "all"];
    descendFrom({
      basis, grid, perTypeLots: [], start: seed, r: 0.03, maxPasses: 1, maxEvaluationsPerSeed: 100, maxYearShare: 0.25,
      isFeasible: (candidate, evaluation) => {
        const feasible = filterViolation(evaluation, candidate, cfg) === null;
        tried.push({ pace: candidate.paceByYear.get(START), feasible, w: evaluation.w });
        return feasible;
      },
      onMove: (fromW, toW) => moves.push([fromW, toW]),
    });
    expect(tried.slice(0, 3).map((entry) => entry.pace)).toEqual([1.5, 1.25, 1]);
    expect(tried.slice(0, 2).map((entry) => entry.feasible)).toEqual([false, false]);
    expect(tried[2].feasible).toBe(true);
    expect(moves).toHaveLength(1);
    expect(moves[0][1]).toBeCloseTo(tried[2].w, CENTIME);
  });
});

describe("palier oracle boundaries (§3.4, D-4)", () => {
  it("a sale at ⌊m·S_y⌋ + 1e-6 passes; the same sale + 2e-6 or +1 sh fails", () => {
    expect(palierViolation([tranche("F-PAL", START, 500 + 1e-6)], [F_PAL], 0.25, START, E)).toBeNull();
    for (const shares of [500 + 2e-6, 501]) {
      expect(palierViolation([tranche("F-PAL", START, shares)], [F_PAL], 0.25, START, E)).toEqual({ rule: "palier", year: START });
    }
  });

  it("two violating years: the label names the earlier one", () => {
    const candidate: Candidate = {
      paceByYear: new Map(), perTypeSaleDate: new Map(),
      tranches: [tranche("F-PAL", 2026, 501), tranche("F-PAL", 2027, 376)], origin: "search-S1",
    };
    const basis = basisOf([F_PAL]);
    const violation = filterViolation(evaluateCandidate({ ...basis, candidate, r: 0.05 }), candidate, filterCfgOf([F_PAL]));
    expect(violation).toEqual({ rule: "palier", year: 2026 });
    expect(violationLabel(violation!)).toBe("hors palier : année 2026");
  });
});

describe("F-7 guardrail rows (§3.3: [start, E] only)", () => {
  it("plan rows stay CEHR-free while the E+1 liquidation row carries 11 500 of CEHR", () => {
    const basis = basisOf([RW1], { annualGrossIncome: 200_000 });
    const candidate = buildCandidate(basis, new Map(horizonOf(10).map((year) => [year, 0])), new Map(), null, "search-S0");
    const evaluation = evaluateCandidate({ ...basis, candidate, r: 0.05 });
    expect(evaluation.scoringSales).toHaveLength(1);
    expect(evaluation.scoringSales[0].saleDate).toBe(`${E + 1}-01-01`);
    for (const row of evaluation.rows) {
      if (row.year <= E) expect(row.result.cehr).toBeLessThanOrEqual(0.005);
    }
    expect(evaluation.rows.find((row) => row.year === E + 1)?.result.cehr).toBeCloseTo(11_500, CENTIME);
    expect(guardrailViolation(evaluation.rows, filterCfgOf([RW1], { ctx: basis.ctx }))).toBeNull();
  });
});

describe("perTypeLotsOf", () => {
  it("returns per-type lots sorted by id, excluding qualified RSU", () => {
    const espp = dossierEspp({ ...ESPP_BASE, id: "E1", shares: 1 });
    const espp2 = dossierEspp({ ...ESPP_BASE, id: "E0", shares: 1 });
    const sorted = perTypeLotsOf([RW1, espp, espp2]);
    expect(sorted.map((entry) => entry.lot.id)).toEqual(["E0", "E1"]);
  });
});
