import { describe, expect, it } from "vitest";
import type { EsppLot } from "../types/domain";
import type { SaleTranche } from "../runway/types";
import { CENTIME, CTX, ESPP_BASE, input, planYear, resolve, RULES } from "../engine/fixtures";
import { simulatePlan } from "../engine/simulate";
import { holdingExceeds } from "../engine/cession";
import { buildSchedule, saleDateIn } from "../runway/schedule";
import { engineSales } from "../runway/project";
import type { PlanVector } from "../runway/types";
import { evaluateCandidate, firstDayAfter, rowSet, sellableUniverse, wMetric } from "./objective";
import type { Candidate, TerminalValuation } from "./types";
import { dossierRsu, rwCtx, rwParams } from "../runway/__fixtures__/rwFixtures";

const E = 2035; // session 2026 + horizon 10 - 1
const RW1_OVERRIDES = {
  id: "RW1", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200,
  availableFromDate: "2026-01-01", vestDate: "2026-03-01",
} as const;
const QUALIFIED_2000 = dossierRsu({ ...RW1_OVERRIDES });

function plan(paces: ReadonlyMap<number, number | "all" | "palier">): PlanVector {
  return { paceByYear: paces, perTypeSaleDate: new Map(), maxYearShare: null };
}

function candidateOf(tranches: readonly SaleTranche[], origin: Candidate["origin"] = "search-S1"): Candidate {
  return { paceByYear: new Map(), perTypeSaleDate: new Map(), tranches, origin };
}

function engineBackedW(tranches: readonly SaleTranche[], lots: readonly ReturnType<typeof dossierRsu>[], scoringSales: readonly { lotId: string; saleDate: string; shares: number; salePricePerShare: number }[], r: number) {
  const plan_ = simulatePlan(
    input(lots.map((entry) => entry.lot), [...engineSales(tranches, lots, rwParams(), rwCtx()), ...scoringSales], rwCtx()),
    resolve,
  );
  return rowSet(plan_, 2026, E).reduce((sum, row) => sum + (row.result.proceeds - row.result.totalTax) * (1 + r) ** (E - row.year), 0);
}

describe("OPT-1 metric arithmetic (pure)", () => {
  it("r = 0 keeps 100 000; r = 0.05 discounts 2026 to 2027", () => {
    const rows = [{ year: 2026, net: 100_000 }, { year: 2027, net: 0 }];
    expect(wMetric(rows, 0, E)).toBeCloseTo(100_000, CENTIME);
    expect(wMetric(rows, 0.05, 2027)).toBeCloseTo(105_000, CENTIME);
  });

  it("the E+1 row (+1 020.00, the CSG deduction) enters with exponent −1", () => {
    const rows = [{ year: 2026, net: 100_000 }, { year: 2027, net: 0 }, { year: 2028, net: 1_020 }];
    expect(wMetric(rows, 0.05, 2027)).toBeCloseTo(105_971.43, CENTIME);
  });
});

describe("OPT-2 regression to the Runway (tax level; the RW-1 lot, E = 2035)", () => {
  const paces = new Map<number, number | "all" | "palier">([[2026, 1], [2027, 1]]);
  const params = rwParams();
  const ctx = rwCtx();
  const calendar = buildSchedule([QUALIFIED_2000], params, RULES, ctx, "regular", plan(paces));
  const candidate = candidateOf(calendar.tranches);

  it("sells 1 500 sh in 2026, 500 sh in 2027, no residual, no scoring sale", () => {
    expect(calendar.tranches.map((t) => [t.year, t.shares])).toEqual([[2026, 1500], [2027, 500]]);
    const evaluation = evaluateCandidate({ lots: [QUALIFIED_2000], params, ctx, resolve, candidate, r: 0.05, terminalValuation: "netLiquidation" });
    expect(evaluation.scoringSales).toEqual([]);
    expect(evaluation.unsellableShares).toBe(0);
    expect(evaluation.residualShares).toBe(0);
  });

  it("Σ totalTax over RS (2026-2028, the CSG row included) = 148 654.38", () => {
    const evaluation = evaluateCandidate({ lots: [QUALIFIED_2000], params, ctx, resolve, candidate, r: 0.05, terminalValuation: "netLiquidation" });
    expect(evaluation.rows.map((row) => row.year)).toEqual([2026, 2027, 2028]);
    const totalTax = evaluation.rows.reduce((sum, row) => sum + row.result.totalTax, 0);
    expect(totalTax).toBeCloseTo(148_654.38, CENTIME);
  });
});

describe("OPT-5 per-type exception boundary (R-7)", () => {
  const espp: EsppLot = {
    ...ESPP_BASE,
    id: "X", shares: 1000, marketValueAtPurchasePerShare: 100,
    purchaseDate: "2023-03-01", availableFromDate: "2026-03-01",
    lossRiskAbsent: true, financialPerformance: 0,
  };
  const run = (saleDate: string) =>
    simulatePlan(
      // The lot's ESPP discount is taxed via payroll (ESPP_BASE), so the context invariant requires the flag (validate.ts).
      input([espp], [{ lotId: "X", saleDate, shares: 1000, salePricePerShare: 130 }], { ...CTX, esppExcludedFromGrossIncome: true }),
      resolve,
    );

  it("sale 2028-03-01: the anniversary is not exceeded — salary G, no PFU", () => {
    const y = planYear(run("2028-03-01"), 2028).result;
    expect(y.cessionSalaryGain).toBeCloseTo(30_000, CENTIME);
    expect(y.cessionPfuGain).toBeCloseTo(0, CENTIME);
  });

  it("sale 2028-03-02: strictly after the anniversary — whole PFU", () => {
    const y = planYear(run("2028-03-02"), 2028).result;
    expect(y.cessionPfuGain).toBeCloseTo(30_000, CENTIME);
    expect(y.cessionSalaryGain).toBeCloseTo(0, CENTIME);
  });
});

describe("OPT-14 leap boundary (R-8)", () => {
  it("2028-02-29 sellable, 2 years: the non-leap 2030 anniversary is 2030-02-28, first day after 2030-03-01", () => {
    expect(firstDayAfter("2028-02-29", 2)).toBe("2030-03-01");
    expect(holdingExceeds("2028-02-29", "2030-02-28", 2)).toBe(false);
    expect(holdingExceeds("2028-02-29", "2030-03-01", 2)).toBe(true);
  });

  it("2026-03-01 sellable, 2 years: first day after = 2028-03-02", () => {
    expect(firstDayAfter("2026-03-01", 2)).toBe("2028-03-02");
    expect(holdingExceeds("2026-03-01", "2028-03-02", 2)).toBe(true);
  });
});

describe("OPT-15 row set identity (R-4)", () => {
  const params = rwParams();
  const ctx = rwCtx();
  const buildTranches = (paces: ReadonlyMap<number, number | "all" | "palier">) =>
    buildSchedule([QUALIFIED_2000], params, RULES, ctx, "regular", plan(paces)).tranches;
  const regular = candidateOf(buildTranches(new Map([[2026, 1], [2027, 1]])));
  const fifteenHundred = candidateOf(buildTranches(new Map([[2026, 1]])));
  const evaluate1500 = () =>
    evaluateCandidate({ lots: [QUALIFIED_2000], params, ctx, resolve, candidate: fifteenHundred, r: 0.05, terminalValuation: "netLiquidation" });

  it("(a) RS of each candidate is its engine rows ∩ [start, E+2]", () => {
    const reg = evaluateCandidate({ lots: [QUALIFIED_2000], params, ctx, resolve, candidate: regular, r: 0.05, terminalValuation: "netLiquidation" });
    expect(reg.rows.map((row) => row.year)).toEqual([2026, 2027, 2028]);
    const c1500 = evaluate1500();
    expect(c1500.rows.map((row) => row.year)).toEqual([2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036, 2037]);
  });

  it("(a) each row is in [2026, E+2] and the values are the engine's own (no rescaling)", () => {
    const c1500 = evaluate1500();
    for (const row of c1500.rows) {
      expect(row.year).toBeGreaterThanOrEqual(2026);
      expect(row.year).toBeLessThanOrEqual(E + 2);
    }
  });

  it("(b) W of each candidate equals the simulatePlan sum over its RS (Runway-candidate input path)", () => {
    const reg = evaluateCandidate({ lots: [QUALIFIED_2000], params, ctx, resolve, candidate: regular, r: 0.05, terminalValuation: "netLiquidation" });
    expect(reg.w).toBeCloseTo(engineBackedW(regular.tranches, [QUALIFIED_2000], reg.scoringSales, 0.05), CENTIME);
    const c1500 = evaluate1500();
    expect(c1500.w).toBeCloseTo(engineBackedW(fifteenHundred.tranches, [QUALIFIED_2000], c1500.scoringSales, 0.05), CENTIME);
  });

  it("(c) rows 2029-2035 of the 1 500-sh candidate are present and zero by the lemma (P1 holds on this fixture)", () => {
    const c1500 = evaluate1500();
    for (const row of c1500.rows) {
      if (row.year >= 2029 && row.year <= 2035) {
        expect(row.result.proceeds).toBe(0);
        expect(row.result.totalTax).toBe(0);
        expect(row.result.cessionSalaryGain + row.result.cessionPfuGain).toBe(0);
      }
    }
    // The regular candidate's RS has no such rows (its span ends at 2028).
    const reg = evaluateCandidate({ lots: [QUALIFIED_2000], params, ctx, resolve, candidate: regular, r: 0.05, terminalValuation: "netLiquidation" });
    expect(reg.rows.some((row) => row.year >= 2029)).toBe(false);
  });

  it("rows 2026-2028 differ between the two candidates (the regular candidate sells 500 sh in 2027)", () => {
    const reg = evaluateCandidate({ lots: [QUALIFIED_2000], params, ctx, resolve, candidate: regular, r: 0.05, terminalValuation: "netLiquidation" });
    const c1500 = evaluate1500();
    const net = (rows: readonly { year: number; result: { proceeds: number; totalTax: number } }[], y: number) =>
      rows.filter((row) => row.year === y).map((row) => row.result.proceeds - row.result.totalTax);
    expect(net(reg.rows, 2027)).not.toEqual(net(c1500.rows, 2027));
    expect(net(reg.rows, 2028)).not.toEqual(net(c1500.rows, 2028));
  });
});

describe("OPT-18 terminal valuation (rev 4; the RW-1 lot, E = 2035, growth pinned at 0.07)", () => {
  const params = rwParams();
  const ctx = rwCtx({ expectedStockGrowthPct: 0.07 });
  const oneThousandFiveHundred = candidateOf(
    buildSchedule([QUALIFIED_2000], params, RULES, ctx, "regular", plan(new Map([[2026, 1]]))).tranches,
  );
  const sellAllBy2027 = candidateOf(
    buildSchedule([QUALIFIED_2000], params, RULES, ctx, "regular", plan(new Map([[2026, 1], [2027, 1]]))).tranches,
  );
  // The same candidate as oneThousandFiveHundred, but the residual 500 sh sold in 2035 instead of liquidated on 2036-01-01:
  // plan sales = the 2026 tranche + 500 sh in 2035; residual 0, so no scoring sale (OPT-18(e), report §6).
  const sellAtE = candidateOf([
    ...oneThousandFiveHundred.tranches,
    { lotId: "RW1", label: "RSU", year: 2035, saleDate: saleDateIn("2026-01-01", 2035, params), shares: 500, fractionOfHeld: 0.25, reason: "optimized" },
  ]);
  const run = (candidate: Candidate, r: number, terminalValuation: TerminalValuation = "netLiquidation") =>
    evaluateCandidate({ lots: [QUALIFIED_2000], params, ctx, resolve, candidate, r, terminalValuation });

  it("(a) exactly one scoring sale of 500 sh on 2036-01-01 at 200 × 1.07^10", () => {
    const evaluation = run(oneThousandFiveHundred, 0.05);
    expect(evaluation.scoringSales).toHaveLength(1);
    expect(evaluation.scoringSales[0].saleDate).toBe("2036-01-01");
    expect(evaluation.scoringSales[0].shares).toBe(500);
    expect(evaluation.scoringSales[0].salePricePerShare).toBeCloseTo(200 * 1.07 ** 10, CENTIME);
  });

  it("(b) the scoring sale is not a plan sale: identical plan figures with or without it, conversion unchanged", () => {
    const withLiquidation = run(oneThousandFiveHundred, 0.05, "netLiquidation");
    const withoutLiquidation = run(oneThousandFiveHundred, 0.05, "grossResidual");
    expect(withoutLiquidation.scoringSales).toEqual([]);
    expect(withLiquidation.conversion).toBeCloseTo(withoutLiquidation.conversion, 12);
    const rowsToE = (rows: readonly { year: number; result: { proceeds: number; totalTax: number } }[]) =>
      rows.filter((row) => row.year <= E).map((row) => [row.year, row.result.proceeds, row.result.totalTax]);
    // Absent rows contribute 0 (§3.1 invariant (ii)(c), the lemma; P1 holds on this fixture): compare
    // values over the union of years with a zero-fill, not row-set identity.
    const byYear = new Map(rowsToE(withLiquidation.rows).map((row) => [row[0], row] as const));
    const byYearWithout = new Map(rowsToE(withoutLiquidation.rows).map((row) => [row[0], row] as const));
    for (const year of new Set([...byYear.keys(), ...byYearWithout.keys()])) {
      expect(byYear.get(year) ?? [year, 0, 0]).toEqual(byYearWithout.get(year) ?? [year, 0, 0]);
    }
  });

  it("(c) RS = engine rows ∩ [2026, 2037], 12 rows", () => {
    const evaluation = run(oneThousandFiveHundred, 0.05);
    expect(evaluation.rows.map((row) => row.year)).toEqual([2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036, 2037]);
  });

  it("(d) W equals the engine-computed sum over RS with the 2036 row at exponent −1", () => {
    const evaluation = run(oneThousandFiveHundred, 0.05);
    const w = evaluation.rows.reduce((sum, row) => sum + (row.result.proceeds - row.result.totalTax) * 1.05 ** (E - row.year), 0);
    expect(evaluation.w).toBeCloseTo(w, CENTIME);
    expect(evaluation.rows.find((row) => row.year === 2036)).toBeDefined();
  });

  it("(e) engine ordering: the hold candidate orders above selling the residual in 2035 at r = 0.05, reversed at r = 0.10", () => {
    const hold = run(oneThousandFiveHundred, 0.05);
    const sell = run(sellAtE, 0.05);
    // Wave-S reference values (report §6): the ordering holds as stated; §3.6 is not qualified.
    expect(hold.w).toBeCloseTo(411_800.66, CENTIME);
    expect(sell.w).toBeCloseTo(409_430.02, CENTIME);
    expect(hold.w).toBeGreaterThan(sell.w);
    const holdHigh = run(oneThousandFiveHundred, 0.10);
    const sellHigh = run(sellAtE, 0.10);
    expect(holdHigh.w).toBeCloseTo(554_819.51, CENTIME);
    expect(sellHigh.w).toBeCloseTo(558_132.30, CENTIME);
    expect(sellHigh.w).toBeGreaterThan(holdHigh.w);
  });

  it("(f) a lot sellable only after 2035-12-31 is not liquidated and is flagged", () => {
    const late = dossierRsu({
      id: "LATE", shares: 100, vestPricePerShare: 200, currentPricePerShare: 200,
      vestDate: "2036-03-01", availableFromDate: "2037-03-01",
    });
    const evaluation = evaluateCandidate({
      lots: [QUALIFIED_2000, late], params, ctx, resolve, candidate: oneThousandFiveHundred, r: 0.05, terminalValuation: "netLiquidation",
    });
    expect(evaluation.unsellableShares).toBe(100);
    expect(evaluation.scoringSales).toHaveLength(1);
    expect(evaluation.scoringSales[0].lotId).toBe("RW1");
    expect(evaluation.scoringSales[0].shares).toBe(500);
  });

  it("anti-regression: a candidate selling all 2 000 sh by 2027 has no scoring sale and RS = 2026-2028", () => {
    const evaluation = run(sellAllBy2027, 0.05);
    expect(evaluation.scoringSales).toEqual([]);
    expect(evaluation.rows.map((row) => row.year)).toEqual([2026, 2027, 2028]);
  });
});

describe("OPT-16 conversion and de-concentration (U2a, U1) — the report formulas", () => {
  const params = rwParams();
  const ctx = rwCtx();

  it("U counts the sellable-by-E universe at the session day; conversion = sold / U", () => {
    expect(sellableUniverse([QUALIFIED_2000], E)).toBe(2000);
    const calendar = buildSchedule([QUALIFIED_2000], params, RULES, ctx, "regular", plan(new Map([[2026, 1], [2027, 1]])));
    const evaluation = evaluateCandidate({
      lots: [QUALIFIED_2000], params, ctx, resolve, candidate: candidateOf(calendar.tranches), r: 0.05, terminalValuation: "netLiquidation",
    });
    expect(evaluation.conversion).toBeCloseTo(1, 9);
    expect(evaluation.residualShares).toBe(0);
    expect(evaluation.deconcentration).toBeCloseTo(0, 9);
  });

  it("the 1 500-sh candidate: conversion 0.75, residual 500 sh, de-concentration = residual / (residual + C_r)", () => {
    const calendar = buildSchedule([QUALIFIED_2000], params, RULES, ctx, "regular", plan(new Map([[2026, 1]])));
    const evaluation = evaluateCandidate({
      lots: [QUALIFIED_2000], params, ctx, resolve, candidate: candidateOf(calendar.tranches), r: 0.05, terminalValuation: "netLiquidation",
    });
    expect(evaluation.conversion).toBeCloseTo(0.75, 9);
    expect(evaluation.residualShares).toBe(500);
    const expectedValue = 500 * 200; // priceFactor(E = 2035) = 1 at g = 0; GROSS, at E
    expect(evaluation.residualValueAtE).toBeCloseTo(expectedValue, CENTIME);
    const expectedDeconcentration = evaluation.residualValueAtE / (evaluation.residualValueAtE + evaluation.cashToE);
    expect(evaluation.deconcentration).toBeCloseTo(expectedDeconcentration, 9);
  });
});
