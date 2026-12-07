// The optimizer run oracles (optimizer design §10, wave O2), on the RW-1 fixture (E = 2035) unless noted.
// The Runway candidates are scored on the same input basis as any candidate, never from StrategyResult
// (§3.2, OPT-15). The pinned plan family of OPT-19 is recomputed through `evaluateCandidate`; the §5.3
// descent is not the spike's enumeration, so the pinned optima are fingerprinted, not expected of it.

import { describe, expect, it } from "vitest";
import { CENTIME, RULES, input } from "../engine/fixtures";
import { runwayDefaultsOf, rulesForYear } from "../config/resolveRules";
import { RULESETS } from "../config/rulesets";
import { validateSimulationInput } from "../engine/validate";
import { marginalRate } from "../engine/household";
import { refreshLots } from "../runway/refresh";
import { dossierRsu, rwCtx, rwParams } from "../runway/__fixtures__/rwFixtures";
import { buildSchedule, saleDateIn } from "../runway/schedule";
import { engineSales } from "../runway/project";
import { optimize, type OptimizeInput, type ProfileResult } from "./optimize";
import { evaluateCandidate, netOf, wMetric } from "./objective";
import { filterViolation, freshSharesSoldByYearOf, palierBindingYearsOf, type FilterConfig } from "./search";
import type { Candidate, TerminalValuation } from "./types";

const CADENCE = runwayDefaultsOf(RULES).refreshCadence;
const E = 2035; // session 2026 + horizon 10 - 1

const RW1 = dossierRsu({
  id: "RW1", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200,
  availableFromDate: "2026-01-01", vestDate: "2026-03-01",
});
// Rev 7 fixture for the palier oracles only: acquired 2024, sellable 2026-01-01, so 2026 is not a vest year.
// F-PAL never carries a tax-total assertion (§10).
const F_PAL = dossierRsu({
  id: "F-PAL", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200,
  availableFromDate: "2026-01-01", grantDate: "2023-03-01", vestDate: "2024-03-01",
});

const resolve = (year: number) => rulesForYear(RULESETS, year);
const run = (over: Partial<OptimizeInput> = {}, ctxOver: Parameters<typeof rwCtx>[0] = {}) =>
  optimize({
    lots: [RW1], params: rwParams(), rules: RULES, ctx: rwCtx(ctxOver), resolve, cadence: CADENCE, ...over,
  });
const runOn = (lots: typeof RW1[], over: Partial<OptimizeInput> = {}) =>
  optimize({
    lots, params: rwParams(), rules: RULES, ctx: rwCtx(), resolve, cadence: CADENCE, ...over,
  });
const regularOf = (profile: ProfileResult) => profile.candidates.find((item) => item.origin === "regular");
const soldSharesIn = (candidate: Candidate, year: number) =>
  candidate.tranches.filter((tranche) => tranche.year === year).reduce((sum, tranche) => sum + tranche.shares, 0);

// Two tranche plans of the OPT-19 family, on the RW-1 lot, priced on the engine's own sale dates.
const planCandidate = (sales: readonly { year: number; shares: number }[], params = rwParams()): Candidate => ({
  paceByYear: new Map(),
  perTypeSaleDate: new Map(),
  tranches: sales.map(({ year, shares }) => ({
    lotId: "RW1", label: "RSU", year, shares,
    saleDate: saleDateIn("2026-01-01", year, params), fractionOfHeld: shares / 2000, reason: "optimized",
  })),
  origin: "search-S0",
});
const planW = (sales: readonly { year: number; shares: number }[], r: number, ctxOver = {}) =>
  evaluateCandidate({
    lots: [RW1], params: rwParams(), ctx: rwCtx({ expectedStockGrowthPct: 0.04, ...ctxOver }),
    resolve, candidate: planCandidate(sales), r, terminalValuation: "netLiquidation" as TerminalValuation,
  }).w;

describe("OPT-3 ranking regression over a feasible Runway candidate (§10)", () => {
  it("F-PAL is legal input: validate.ts accepts the F-PAL dossier and the regular plan's sales", () => {
    const params = rwParams();
    const ctx = rwCtx();
    const calendar = buildSchedule([F_PAL], params, RULES, ctx, "regular");
    const sales = engineSales(calendar.tranches, [F_PAL], params, ctx);
    expect(() => validateSimulationInput(input([F_PAL.lot], sales, ctx), RULES)).not.toThrow();
  });

  it("guardrails off, palier null: each profile's reported best ranks at least the regular candidate (tolerance 0.005)", () => {
    const result = run({ avoidCehr: false, tmiCeiling: null, maxYearShare: null });
    expect(result.status).toBe("ok");
    for (const profile of result.profiles) {
      const regular = regularOf(profile);
      expect(regular).toBeDefined();
      expect(profile.reportedBest).not.toBeNull();
      expect(profile.reportedBest!.w).toBeGreaterThanOrEqual(regular!.w - 0.005);
    }
  });

  it("default config labels the regular candidate « hors palier » on F-PAL (non-vacuity)", () => {
    const result = runOn([F_PAL]);
    expect(result.status).toBe("ok");
    for (const profile of result.profiles) {
      const regular = regularOf(profile);
      expect(regular?.feasible).toBe(false);
      expect(regular?.label).toBe("hors palier : année 2026");
    }
  });
});

describe("R-21 boundary data (§3.4, F-2/R-21)", () => {
  it("V = 400 000 below 1.5·target/m = 1 800 000: the palier is not inert for euro steps", () => {
    const result = run();
    expect(result.status).toBe("ok");
    expect(result.r21.v).toBeCloseTo(400_000, CENTIME);
    expect(result.r21.threshold).toBeCloseTo(1_800_000, CENTIME);
    expect(result.r21.palierInert).toBe(false);
  });

  it("V = 400 000 above 1.5·target/m = 300 000: the palier is inert for euro steps", () => {
    const result = run({ params: rwParams({ targetAnnualAcquisitionGain: 50_000 }) });
    expect(result.status).toBe("ok");
    expect(result.r21.v).toBeCloseTo(400_000, CENTIME);
    expect(result.r21.threshold).toBeCloseTo(300_000, CENTIME);
    expect(result.r21.palierInert).toBe(true);
  });
});

describe("OPT-6 determinism (same input twice)", () => {
  it("identical pace vectors, per-type choices, bit-equal W and identical evaluation counts", () => {
    const first = run({ maxYearShare: null });
    const second = run({ maxYearShare: null });
    expect(second.evaluationsTotal).toBe(first.evaluationsTotal);
    for (let index = 0; index < first.profiles.length; index++) {
      const a = first.profiles[index];
      const b = second.profiles[index];
      expect([...(b.ownFinals.S0?.candidate.paceByYear ?? [])]).toEqual([...(a.ownFinals.S0?.candidate.paceByYear ?? [])]);
      expect([...(b.ownFinals.S0?.candidate.perTypeSaleDate ?? [])]).toEqual([...(a.ownFinals.S0?.candidate.perTypeSaleDate ?? [])]);
      expect(b.ownFinals.S0?.w).toBe(a.ownFinals.S0?.w);
      expect(b.ownFinals.S0?.evaluations).toBe(a.ownFinals.S0?.evaluations);
      expect(b.ownFinals.S1?.w).toBe(a.ownFinals.S1?.w);
      expect(b.ownFinals.S1?.evaluations).toBe(a.ownFinals.S1?.evaluations);
      expect(b.reportedBest?.w).toBe(a.reportedBest?.w);
      expect([...(b.reportedBest?.candidate.paceByYear ?? [])]).toEqual([...(a.reportedBest?.candidate.paceByYear ?? [])]);
      expect(b.candidates.map((item) => item.w)).toEqual(a.candidates.map((item) => item.w));
    }
  });
});

describe("OPT-13 CEHR exposure (RW-1, palier null)", () => {
  const cehrOn = run({ avoidCehr: true, maxYearShare: null });
  const cehrOff = run({ avoidCehr: false, maxYearShare: null });

  it("(a) guardrail ON: the reported plan sells at most 950 sh in 2026, with zero CEHR on rows ≤ E", () => {
    for (const profile of cehrOn.profiles) {
      expect(profile.status).toBe("ok");
      const best = profile.reportedBest!;
      expect(soldSharesIn(best.candidate, 2026)).toBeLessThanOrEqual(950 + 1e-6);
      for (const row of best.rows) {
        if (row.year > E) continue;
        expect(row.result.cehr).toBeLessThanOrEqual(0.005);
      }
    }
  });

  it("(b) guardrail OFF: the regular candidate carries 3 300.00 of CEHR in 2026 (base 300 000); W_OFF ≥ W_ON", () => {
    for (let index = 0; index < cehrOn.profiles.length; index++) {
      const on = cehrOn.profiles[index];
      const off = cehrOff.profiles[index];
      const regular = off.candidates.find((item) => item.origin === "regular")!;
      expect(regular.rows.find((row) => row.year === 2026)?.result.cehr).toBeCloseTo(3300, CENTIME);
      expect(off.reportedBest!.w).toBeGreaterThanOrEqual(on.reportedBest!.w - 0.005);
    }
  });
});

describe("OPT-19 profile divergence (report §4; RW-1, g = 0.04, CEHR ON, palier null)", () => {
  const PINNED_A = [{ year: 2034, shares: 500 }, { year: 2035, shares: 500 }];
  const PINNED_B = [{ year: 2026, shares: 750 }, { year: 2027, shares: 750 }];
  const params = rwParams();
  const ctx = rwCtx({ expectedStockGrowthPct: 0.04 });
  const run04 = run({ avoidCehr: true, maxYearShare: null }, { expectedStockGrowthPct: 0.04 });
  const filterCfg = (): FilterConfig => ({
    start: 2026, E, avoidCehr: true, tmiCeiling: null, maxYearShare: null, rules: RULES, ctx, lots: [RW1],
  });

  it("pinned fingerprints: A wins at r = 0.03, B wins at r = 0.05 (W recomputed through evaluateCandidate)", () => {
    expect(planW(PINNED_A, 0.03)).toBeCloseTo(372_606.22, CENTIME);
    expect(planW(PINNED_A, 0.05)).toBeCloseTo(370_824.55, CENTIME);
    expect(planW(PINNED_B, 0.03)).toBeCloseTo(348_642.70, CENTIME);
    expect(planW(PINNED_B, 0.05)).toBeCloseTo(391_694.48, CENTIME);
    expect(planW(PINNED_A, 0.03)).toBeGreaterThan(planW(PINNED_B, 0.03));
    expect(planW(PINNED_B, 0.05)).toBeGreaterThan(planW(PINNED_A, 0.05));
  });

  it("both pinned plans are feasible under the CEHR guardrail (their only CEHR sits in row 2036, outside [start, E])", () => {
    for (const sales of [PINNED_A, PINNED_B]) {
      const candidate = planCandidate(sales, params);
      const evaluation = evaluateCandidate({ lots: [RW1], params, ctx, resolve, candidate, r: 0.05, terminalValuation: "netLiquidation" });
      expect(filterViolation(evaluation, candidate, filterCfg())).toBeNull();
    }
  });

  // The spike enumerated the 1 331-plan family (report §4); the §5.3 descent does not: it reaches
  // 375-share tranches here, never 500-share ones, so the pinned optima are not its outputs. The weaker
  // design claim holds instead: the two profiles report different plans, and each reported W recomputes.
  it("the descent's reported bests differ between r = 0.03 and r = 0.05, each recomputing through evaluateCandidate", () => {
    const secure = run04.profiles.find((profile) => profile.id === "secure")!;
    const medium = run04.profiles.find((profile) => profile.id === "medium")!;
    expect([...secure.reportedBest!.candidate.paceByYear]).not.toEqual([...medium.reportedBest!.candidate.paceByYear]);
    for (const profile of [secure, medium]) {
      const best = profile.reportedBest!;
      const w = evaluateCandidate({
        lots: [RW1], params, ctx, resolve, candidate: best.candidate, r: profile.r, terminalValuation: "netLiquidation",
      }).w;
      expect(w).toBeCloseTo(best.w, CENTIME);
    }
  });

  it("(a) g = 0 with CEHR ON: the three profiles report the same full candidate, not merely the same pace map", () => {
    const same = run({ avoidCehr: true, maxYearShare: null }, { expectedStockGrowthPct: 0 });
    expect(same.status).toBe("ok");
    const [secure, medium, risky] = same.profiles;
    const first = secure.reportedBest!.candidate;
    expect(first.paceByYear.size).toBeGreaterThan(0); // a Runway best with an empty pace map cannot pass vacuously
    for (const other of [medium, risky]) {
      const best = other.reportedBest!.candidate;
      expect(best.origin).toBe(first.origin);
      expect([...best.paceByYear]).toEqual([...first.paceByYear]);
      expect([...best.perTypeSaleDate]).toEqual([...first.perTypeSaleDate]);
      expect(best.tranches).toEqual(first.tranches);
    }
  });

  it("(b) g = 0 with CEHR OFF: divergence exists (the risky profile reports a different plan)", () => {
    const off = run({ avoidCehr: false, maxYearShare: null }, { expectedStockGrowthPct: 0 });
    expect(off.status).toBe("ok");
    const [secure, , risky] = off.profiles;
    expect([...risky.reportedBest!.candidate.paceByYear]).not.toEqual([...secure.reportedBest!.candidate.paceByYear]);
  });
});

describe("Runway scoring failures are per candidate (§3.2, §6.1, B5)", () => {
  // grossResidual removes the E+1 liquidation, so of the Runway candidates only waitThenCapped reaches
  // 2031. Scoring order is seeds → regular → waitThenCapped → waitLiquidateAll → descents: the one-shot
  // throw is consumed in waitThenCapped scoring and no descent alternative can see it.
  it("a thrown resolve(2031) is carried in runwayErrors[waitThenCapped]; the other profiles still rank", () => {
    let thrown = false;
    const resolveOnce = (year: number) => {
      if (year === 2031 && !thrown) {
        thrown = true;
        throw new Error("runway boom");
      }
      return resolve(year);
    };
    const result = run({ resolve: resolveOnce, terminalValuation: "grossResidual", paceSteps: [0] });
    expect(result.status).toBe("ok");
    expect(result.runwayErrors).toEqual({ waitThenCapped: "runway boom" });
    for (const profile of result.profiles) {
      expect(profile.status).toBe("ok");
      expect(profile.reportedBest).not.toBeNull();
      expect(profile.candidates.some((item) => item.origin === "regular")).toBe(true);
      expect(profile.candidates.some((item) => item.origin === "waitLiquidateAll")).toBe(true);
      expect(profile.candidates.some((item) => item.origin === "waitThenCapped")).toBe(false);
    }
  });
});

describe("Cross-scoring (§5.5, §5.4 evaluation accounting)", () => {
  it("exactly 11 evaluations: 1 S0 + 1 S1 step + 6 seeded descents + 3 runway, no cross-score multiplication", () => {
    let resolveCalls = 0;
    const counting = (year: number) => {
      resolveCalls += 1;
      return resolve(year);
    };
    const result = run({ paceSteps: [0], maxEvaluationsPerSeed: 1, maxPasses: 1, terminalValuation: "grossResidual", resolve: counting });
    expect(result.status).toBe("ok");
    // The single S1 selection evaluation is shared by the three profiles (optimize.ts:372-374), so it
    // appears once, not once per profile. 46 = 3+3 (seeds) + 18 (six seeded descents) + 6+9+7 (Runway).
    expect(result.evaluationsTotal).toBe(11);
    expect(resolveCalls).toBe(46);
  });

  it("each profile's reported W dominates every other profile's own final re-weighted at its r", () => {
    const result = run({ avoidCehr: true, maxYearShare: null }, { expectedStockGrowthPct: 0.04 });
    expect(result.status).toBe("ok");
    for (const profile of result.profiles) {
      const best = profile.reportedBest!;
      expect(best.w).toBeCloseTo(wMetric(best.rows.map(netOf), profile.r, E), CENTIME);
      for (const other of result.profiles) {
        if (other.id === profile.id) continue;
        for (const seed of ["S0", "S1"] as const) {
          const final = other.ownFinals[seed];
          if (final === null) continue;
          const w = evaluateCandidate({
            lots: [RW1], params: rwParams(), ctx: rwCtx({ expectedStockGrowthPct: 0.04 }),
            resolve, candidate: final.candidate, r: profile.r, terminalValuation: "netLiquidation",
          }).w;
          expect(best.w).toBeGreaterThanOrEqual(w - 0.005);
        }
      }
    }
  });
});

describe("Failure classes (§9.1, OPT-9 reformulated for optimize)", () => {
  it("F1 — a seed-level throw is global: fatal once, no profiles ranked", () => {
    const throwing = (() => { throw new Error("engine exploded"); }) as unknown as OptimizeInput["resolve"];
    const result = run({ resolve: throwing, maxYearShare: null });
    expect(result.status).toBe("fatal");
    expect(result.message).toBe("engine exploded");
    expect(result.profiles).toEqual([]);
  });

  // The resolver is shared by seeds, Runway scoring and the three descents, so a year-throw always lands
  // in the seed phase. A usable mid-search throw throws exactly once: the S0 seed's span covers every
  // year of the horizon, so the first 2037 resolution is the seed's; the second lands in the secure
  // profile's descent, which runs first.
  it("F2 — a mid-search throw is scoped to its profile: secure shows f2, the other two compute", () => {
    let calls = 0;
    const midSearchThrow = (year: number) => {
      if (year === 2037 && calls++ === 1) throw new Error("engine exploded");
      return rulesForYear(RULESETS, year);
    };
    const result = run({ resolve: midSearchThrow, maxYearShare: null });
    expect(result.status).toBe("ok");
    expect(result.profiles.map((profile) => [profile.id, profile.status])).toEqual([["secure", "f2"], ["medium", "ok"], ["risky", "ok"]]);
    expect(result.profiles[0].f2Message).toBe("engine exploded");
    // M1 accounting: 6 seeds (S0 + 5 S1 steps) + 3 Runway + 1 evaluation spent before the secure F2
    // throw (charged by descendSeed's finally) + 4 completed descents × 141 = 574.
    expect(result.evaluationsTotal).toBe(574);
  });

  it("F3 — no feasible seed: every row of S0 carries CEHR above the band, so each profile reports f3 with the blocking rule", () => {
    const result = run({ avoidCehr: true, maxYearShare: null }, { annualGrossIncome: 300_000 });
    for (const profile of result.profiles) {
      expect(profile.status).toBe("f3");
      expect(profile.f3Rule).toBe("CEHR");
      expect(profile.reportedBest).toBeNull();
    }
  });

  it("F4 — a tiny budget stops each seed with « budget », flags F4, and still returns the best-so-far", () => {
    const result = run({ maxEvaluationsPerSeed: 5, maxYearShare: null });
    expect(result.status).toBe("ok");
    for (const profile of result.profiles) {
      expect(profile.status).toBe("ok");
      expect(profile.f4).toEqual(["S0", "S1"]);
      expect(profile.ownFinals.S0?.stopReason).toBe("budget");
      expect(profile.ownFinals.S1?.stopReason).toBe("budget");
      expect(profile.ownFinals.S0?.evaluations).toBeLessThanOrEqual(5);
      expect(profile.ownFinals.S1?.evaluations).toBeLessThanOrEqual(5);
      expect(profile.reportedBest).not.toBeNull();
    }
  });

  // Baseline no-sale run carrying CEHR: the P1 check reads the S0 rows on event-free years; with the CEHR
  // guardrail off (so S0 stays feasible) the profile computes, is labelled « métrique non comparable » and
  // is not ranked.
  it("F5 — the P1 label: the profile is labelled, not ranked", () => {
    const result = run({ avoidCehr: false, tmiCeiling: null, maxYearShare: null }, { annualGrossIncome: 260_000 });
    for (const profile of result.profiles) {
      expect(profile.status).toBe("ok");
      expect(profile.p1FailureYear).toBe(2028);
      expect(profile.p1Label).toBe("métrique non comparable : CEHR des autres revenus, année 2028");
      expect(profile.reportedBest).toBeNull();
      expect(profile.candidates.length).toBeGreaterThan(0);
    }
  });
});

// Wave 11.3 review: the UI reads carried facts, so the run must surface them and the refresh report (§3.1, §3.4).
describe("carried UI facts and the refresh report (wave 11.3)", () => {
  const refreshParams = (annualGrantValueEur: number, horizonYears = 10) => rwParams({
    horizonYears,
    refresh: { annualGrantValueEur, referencePricePerShare: 200 },
  });

  it("spanEnd equals the engine plan's last row, including a refresh-extended grossResidual span", () => {
    const params = refreshParams(40_000);
    const net = run({ params });
    expect(net.status).toBe("ok");
    for (const profile of net.profiles) {
      for (const ranked of profile.candidates) {
        expect(ranked.spanEnd).toBe(ranked.rows[ranked.rows.length - 1].year);
      }
    }
    const gross = run({ params, terminalValuation: "grossResidual" });
    expect(gross.status).toBe("ok");
    expect(refreshLots(CADENCE, params, rwCtx()).lots.length).toBeGreaterThan(0);
    const best = gross.profiles[0].reportedBest;
    expect(best).not.toBeNull();
    expect(best!.spanEnd).toBe(best!.rows[best!.rows.length - 1].year);
    expect(best!.spanEnd).toBeGreaterThan(2027); // 2027 would be the dossier-only span.
  });

  it("palierBindingYears and freshSharesSoldByYear match the filter's own verdict on the composed lots", () => {
    const params = refreshParams(40_000);
    const result = run({ params });
    expect(result.status).toBe("ok");
    const all = [RW1, ...refreshLots(CADENCE, params, rwCtx()).lots];
    for (const profile of result.profiles) {
      for (const ranked of profile.candidates) {
        expect(ranked.palierBindingYears).toEqual(
          palierBindingYearsOf(ranked.candidate.tranches, all, result.settings.maxYearShare, result.start, result.E),
        );
        expect(ranked.freshSharesSoldByYear).toEqual(
          freshSharesSoldByYearOf(ranked.candidate.tranches, all, result.start, result.E),
        );
      }
    }
  });

  it("tmiMax is the hand-derived maximum of marginalRate over rows [start, E]", () => {
    const result = run();
    expect(result.status).toBe("ok");
    const parts = rwCtx().householdParts;
    for (const profile of result.profiles) {
      for (const ranked of profile.candidates) {
        const rates = ranked.rows
          .filter((row) => row.year >= result.start && row.year <= result.E)
          .map((row) => marginalRate(row.result.householdTaxableBase / parts, RULES.incomeTax.scalePerPart));
        expect(ranked.tmiMax).not.toBeNull();
        expect(ranked.tmiMax!).toBeCloseTo(Math.max(...rates), CENTIME);
      }
    }
  });

  it("the refresh report surfaces rounded-to-zero grants and unmodelled years on a long horizon", () => {
    const result = run({ params: refreshParams(100, 12) });
    expect(result.status).toBe("ok");
    expect(result.refresh.modelledGrants).toEqual([2027, 2028, 2029, 2030, 2031, 2032]);
    expect(result.refresh.grantsRoundedToZero).toEqual(result.refresh.modelledGrants);
    expect(result.refresh.unmodelledGrantsFrom).toBe(2033);
  });
});
