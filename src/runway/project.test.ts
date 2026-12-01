import { describe, expect, it } from "vitest";
import { input, pfu, resolve, RULES } from "../engine/fixtures";
import { simulatePlan } from "../engine/simulate";
import { runwayDefaultsOf } from "../config/resolveRules";
import { isRunwayError, type EngineLot, type RunwayParams, type StrategyResult, type StrategyYear } from "./types";
import { projectStrategy } from "./project";
import { refreshLots } from "./refresh";
import { buildSchedule } from "./schedule";
import { dossierEspp, dossierRsu, rwCtx, rwParams, salesOf } from "./__fixtures__/rwFixtures";

const CADENCE = runwayDefaultsOf(RULES).refreshCadence;
const ctx = rwCtx();

// RW-1 lot: 2 000 shares, vest 200, sellable 2026-01-01, price 200 (qualified).
const Q2000 = dossierRsu({ id: "Q", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200, availableFromDate: "2026-01-01" });

function project(lots: EngineLot[], params: RunwayParams = rwParams(), strategy: StrategyResult["strategy"] = "regular", c = ctx): StrategyResult {
  const result = projectStrategy(lots, params, RULES, c, strategy, resolve, CADENCE);
  if (isRunwayError(result)) throw new Error(`unexpected FATAL: ${result.error}`);
  return result;
}

function row(result: StrategyResult, year: number): StrategyYear {
  const hit = result.years.find((entry) => entry.year === year);
  if (hit === undefined) throw new Error(`no row ${year}`);
  return hit;
}

describe("RW-8 / RW-9 / RW-3: regular strategy, tax of the projected years", () => {
  it("RW-8: 2026 total tax 118 119.85 at TMI 45 %; RW-9: 2027 total tax 31 554.53 at TMI 41 %", () => {
    const result = project([Q2000]);
    expect(row(result, 2026).totalTax).toBeCloseTo(118119.85, 2);
    expect(row(result, 2026).tmi).toBeCloseTo(0.45, 9);
    expect(row(result, 2026).ir).toBeCloseTo(59019.85, 2);
    expect(row(result, 2026).ps).toBeCloseTo(55800, 2);
    expect(row(result, 2026).cehr).toBeCloseTo(3300, 2);
    // Proceeds 1 500 x 200 = 300 000, less the year's total tax 118 119.85.
    expect(row(result, 2026).netProceeds).toBeCloseTo(181880.15, 2);
    expect(row(result, 2027).ir).toBeCloseTo(12954.53, 2);
    expect(row(result, 2027).ps).toBeCloseTo(18600, 2);
    expect(row(result, 2027).totalTax).toBeCloseTo(31554.53, 2);
    expect(row(result, 2027).tmi).toBeCloseTo(0.41, 9);
  });

  it("RW-3: strategy A has no overshoot in any computed row", () => {
    const result = project([Q2000]);
    const computed = result.years.filter((entry) => entry.row === "computed");
    expect(computed.length).toBeGreaterThan(0);
    expect(computed.every((entry) => Math.abs(entry.overshoot ?? 0) < 0.005)).toBe(true);
    expect(result.overshootYears).toBe(0);
  });
});

describe("RW-2 D8 tax halves through the projection (same capConsumed 300 000)", () => {
  const two = [
    dossierRsu({ id: "L1", shares: 1000, vestPricePerShare: 300, currentPricePerShare: 300, availableFromDate: "2026-01-01" }),
    dossierRsu({ id: "L2", shares: 1000, vestPricePerShare: 100, currentPricePerShare: 300, availableFromDate: "2026-01-01" }),
  ];

  it("FIFO 2026 tax 118 119.85; low-acquisition-first 187 519.85; capConsumed 300 000 both", () => {
    const fifo = project(two, rwParams({ ordering: "fifo" }));
    const low = project(two, rwParams({ ordering: "lowAcquisitionFirst" }));
    expect(row(fifo, 2026).totalTax).toBeCloseTo(118119.85, 2);
    expect(row(low, 2026).totalTax).toBeCloseTo(187519.85, 2);
    expect(row(fifo, 2026).capConsumed).toBeCloseTo(300000, 2);
    expect(row(low, 2026).capConsumed).toBeCloseTo(300000, 2);
  });
});

describe("RW-10 / RW-14 / RW-4 / RW-5: waiting strategies and the prior realised gain", () => {
  it("RW-10: B1 overshoot year 2029 is 100 000 over the cap, total tax 181 319.85 at TMI 45 %", () => {
    const result = project([Q2000], rwParams(), "waitLiquidateAll");
    expect(row(result, 2029).overshoot).toBeCloseTo(100000, 2);
    expect(row(result, 2029).totalTax).toBeCloseTo(181319.85, 2);
    expect(row(result, 2029).tmi).toBeCloseTo(0.45, 9);
    expect(result.overshootYears).toBe(1);
  });

  it("RW-14: a prior realised qualified gain of 100 000 leaves room 200 000 and no overshoot", () => {
    const prior = rwCtx({ realizedGains: [{ year: 2026, qualifiedGain: 100000, capitalGains: 0 }] });
    const result = project([Q2000], rwParams({ horizonYears: 1, waitYears: 0 }), "regular", prior);
    expect(row(result, 2026).capConsumed).toBeCloseTo(200000, 2);
    expect(row(result, 2026).overshoot).toBeCloseTo(0, 2);
  });

  it("RW-4 / RW-5: B2 blocks the stock until 2029 and the blocked stock follows the ledger", () => {
    const result = project([Q2000], rwParams(), "waitThenCapped");
    expect([2026, 2027, 2028, 2029, 2030].map((year) => row(result, year).blockedStock)).toEqual([
      400000, 400000, 400000, 100000, 0,
    ]);
    expect(result.blockedYears).toBe(4);
    expect(result.overshootYears).toBe(0);
    expect(result.residualHeldAtEnd).toBe(0);
    expect([2026, 2027, 2028, 2029, 2030].map((year) => row(result, year).heldQualifiedEnd)).toEqual([
      2000, 2000, 2000, 500, 0,
    ]);
  });
});

describe("RW-1 / RW-22 / RW-25: row set, span and horizon", () => {
  it("RW-1: totalTaxHorizon 148 654.38 over the computed rows 2026-2028; pendingCsgCarry 0", () => {
    const result = project([Q2000]);
    expect(result.rowSet).toEqual({ from: 2026, to: 2028 });
    expect(result.totalTaxHorizon).toBeCloseTo(148654.38, 2);
    expect(result.pendingCsgCarry).toBe(0);
    expect(result.maxTmi).toBeCloseTo(0.45, 9);
  });

  it("RW-22: rows after the engine span are stock-only, with no tax and no D19", () => {
    const result = project([Q2000], rwParams(), "waitThenCapped");
    expect(result.engineSpan).toEqual({ start: 2026, end: 2031 });
    const stockOnly = result.years.filter((entry) => entry.year >= 2032);
    expect(stockOnly.map((entry) => entry.row)).toEqual(["stockOnly", "stockOnly", "stockOnly", "stockOnly"]);
    expect(stockOnly.every((entry) => entry.totalTax === null && entry.d19 === null)).toBe(true);
    expect(result.computedYears).toBe(6);
  });

  it("RW-25: horizon 2 keeps rows 2026-2027; the N+1 deduction is reported as pending", () => {
    const result = project([Q2000], rwParams({ horizonYears: 2, waitYears: 1 }));
    expect(result.rowSet).toEqual({ from: 2026, to: 2027 });
    expect(result.totalTaxHorizon).toBeCloseTo(149674.38, 2);
    expect(result.pendingCsgCarry).toBeCloseTo(-1020, 2);
  });
});

describe("RW-26: FATAL versus FLAGGED on the income", () => {
  it("annualGrossIncome -1 is FATAL: no projection", () => {
    const result = projectStrategy([Q2000], rwParams(), RULES, rwCtx({ annualGrossIncome: -1 }), "regular", resolve, CADENCE);
    expect(isRunwayError(result)).toBe(true);
  });

  it("annualGrossIncome 0 is accepted: the projection runs", () => {
    const result = projectStrategy([Q2000], rwParams(), RULES, rwCtx({ annualGrossIncome: 0 }), "regular", resolve, CADENCE);
    expect(isRunwayError(result)).toBe(false);
  });
});

describe("per-type dossier lot through the projection", () => {
  it("an ESPP lot is sold whole in its first sellable year and its row carries the engine's tax", () => {
    const espp = dossierEspp({ id: "E", shares: 1000, currentPricePerShare: 150, availableFromDate: "2026-03-01", purchaseDate: "2026-03-01" });
    const payroll = rwCtx({ esppExcludedFromGrossIncome: true });
    const result = project([espp], rwParams({ horizonYears: 2, waitYears: 1 }), "regular", payroll);
    const tranches = row(result, 2026).tranches;
    expect(tranches.map((tranche) => [tranche.lotId, tranche.shares])).toEqual([["E", 1000]]);
    const engine = pfu(simulatePlan(input([espp.lot], salesOf(tranches, [espp]), payroll), resolve), 2026);
    expect(row(result, 2026).totalTax).toBeCloseTo(engine.totalTax, 2);
  });
});

describe("refresh through the projection (RW-21, RW-24, RW-32)", () => {
  const GRANT_2027 = { annualGrantValueEur: 120000, referencePricePerShare: 200 };

  it("RW-21: the four grants of the window give the 475 200 profile over 2029-2035, rows 2026-2035 computed", () => {
    const result = project([], rwParams({ refresh: GRANT_2027 }));
    const gains = [2029, 2030, 2031, 2032, 2033, 2034, 2035].map((year) => row(result, year).acquisitionGain ?? 0);
    expect(gains).toEqual([44800, 74400, 104000, 118800, 74000, 44400, 14800]);
    expect(gains.reduce((sum, value) => sum + value, 0)).toBeCloseTo(475200, 2);
    expect(result.engineSpan.end).toBe(2036);
    expect(result.computedYears).toBe(10);
  });

  it("RW-24: the modelled grants are 2027-2030 and the 2031 grant is flagged as outside the window", () => {
    const result = project([], rwParams({ refresh: GRANT_2027 }));
    expect(result.modelledGrants).toEqual([2027, 2028, 2029, 2030]);
    expect(result.unmodelledGrantsFrom).toBe(2031);
  });

  it("RW-32: with growth 5 %, the cliff of grant 2027 floors to 136 shares at the 2028 vest price 220.50", () => {
    const grown = rwCtx({ expectedStockGrowthPct: 0.05 });
    const params = rwParams({ refresh: GRANT_2027 });
    const { lots } = refreshLots(CADENCE, params, grown);
    expect(lots.find((entry) => entry.lot.id === "refresh:2027:0")?.lot.shares).toBe(136);
    expect(lots.find((entry) => entry.lot.id === "refresh:2027:0")?.lot).toMatchObject({ vestPricePerShare: 220.5 });
  });

  it("RW-29 (flag-set): with lossRiskAbsent true the D19 agreement with the engine still holds", () => {
    const flagged = dossierRsu({ id: "Q", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 220, availableFromDate: "2026-01-01", lossRiskAbsent: true });
    const result = project([flagged], rwParams(), "waitThenCapped");
    const { tranches } = buildSchedule([flagged], rwParams(), RULES, ctx, "waitThenCapped");
    const plan = simulatePlan(input([flagged.lot], salesOf(tranches, [flagged]), ctx), resolve);
    for (const entry of plan) {
      const display = row(result, entry.year).d19;
      if (display === null) continue;
      expect(Math.abs(display.salaryGain - entry.result.cessionSalaryGain)).toBeLessThan(0.005);
      expect(Math.abs(display.pfuGain - entry.result.cessionPfuGain)).toBeLessThan(0.005);
    }
    const exceptions = result.years.reduce((sum, entry) => sum + (entry.d19?.exceptionTranches ?? 0), 0);
    expect(exceptions).toBe(tranches.length);
  });
});
