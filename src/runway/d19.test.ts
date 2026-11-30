import { describe, expect, it } from "vitest";
import { input, resolve, RULES } from "../engine/fixtures";
import { simulatePlan } from "../engine/simulate";
import { runwayDefaultsOf } from "../config/resolveRules";
import { projectStrategy } from "./project";
import { d19YearDisplay } from "./d19";
import { buildSchedule } from "./schedule";
import { isRunwayError, type EngineLot, type RunwayParams, type StrategyResult, type StrategyYear } from "./types";
import { dossierRsu, rwCtx, rwParams, salesOf } from "./__fixtures__/rwFixtures";

const CADENCE = runwayDefaultsOf(RULES).refreshCadence;
const ctx = rwCtx();
const Q2000 = dossierRsu({ id: "Q", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200, availableFromDate: "2026-01-01" });

function project(lots: EngineLot[], params: RunwayParams, strategy: StrategyResult["strategy"]): StrategyResult {
  const result = projectStrategy(lots, params, RULES, ctx, strategy, resolve, CADENCE);
  if (isRunwayError(result)) throw new Error(`unexpected FATAL: ${result.error}`);
  return result;
}

function row(result: StrategyResult, year: number): StrategyYear {
  const hit = result.years.find((entry) => entry.year === year);
  if (hit === undefined) throw new Error(`no row ${year}`);
  return hit;
}

// The engine's per-year cession sums for the same calendar the projection sells.
function engineYears(lots: EngineLot[], params: RunwayParams, strategy: StrategyResult["strategy"]) {
  const { tranches } = buildSchedule(lots, params, RULES, ctx, strategy);
  return simulatePlan(input(lots.map((entry) => entry.lot), salesOf(tranches, lots), ctx), resolve);
}

function expectAgreement(result: StrategyResult, lots: EngineLot[], params: RunwayParams, strategy: StrategyResult["strategy"]): void {
  for (const entry of engineYears(lots, params, strategy)) {
    const display = row(result, entry.year).d19;
    if (display === null) continue;
    expect(Math.abs(display.salaryGain - entry.result.cessionSalaryGain)).toBeLessThan(0.005);
    expect(Math.abs(display.pfuGain - entry.result.cessionPfuGain)).toBeLessThan(0.005);
  }
}

describe("RW-19: D19 display agreement with the engine (after loss netting)", () => {
  it("salary and PFU per year equal the engine's cession sums within 0.005 (B2 wait, the RW-5 lot)", () => {
    const params = rwParams();
    expectAgreement(project([Q2000], params, "waitThenCapped"), [Q2000], params, "waitThenCapped");
  });

  it("the same agreement on the RW-2 low-acquisition fixture (two lots, one sale date)", () => {
    const two = [
      dossierRsu({ id: "L1", shares: 1000, vestPricePerShare: 300, currentPricePerShare: 300, availableFromDate: "2026-01-01" }),
      dossierRsu({ id: "L2", shares: 1000, vestPricePerShare: 100, currentPricePerShare: 300, availableFromDate: "2026-01-01" }),
    ];
    const params = rwParams({ ordering: "lowAcquisitionFirst" });
    expectAgreement(project(two, params, "regular"), two, params, "regular");
  });

  it("budgetUsed of the year equals the consumed budget of its sales (the RW-4 lot under B1)", () => {
    const result = project([Q2000], rwParams(), "waitLiquidateAll");
    expect(row(result, 2029).d19?.budgetUsed).toBeCloseTo(row(result, 2029).d19?.pfuGain ?? NaN, 2);
  });
});

describe("RW-29: the user's profile and the flag-set variant", () => {
  it("lossRiskAbsent false: no exception in any year, provenance false-import", () => {
    const result = project([Q2000], rwParams(), "waitThenCapped");
    const computed = result.years.filter((entry) => entry.row === "computed");
    expect(computed.every((entry) => entry.d19?.exceptionTranches === 0)).toBe(true);
    expect(computed.every((entry) => entry.d19?.lossRiskAbsent === "false-import")).toBe(true);
  });

  it("lossRiskAbsent true (what-if): every sale over two years after sellable is an exception, and agreement holds", () => {
    const flagged = dossierRsu({ id: "Q", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 220, availableFromDate: "2026-01-01", lossRiskAbsent: true });
    const params = rwParams();
    const result = project([flagged], params, "waitThenCapped");
    expectAgreement(result, [flagged], params, "waitThenCapped");
    const sales = engineYears([flagged], params, "waitThenCapped").flatMap((entry) => entry.result.cessionPfuGain > 0 ? [entry.year] : []);
    expect(sales.length).toBeGreaterThan(0);
    const exceptions = result.years.reduce((sum, entry) => sum + (entry.d19?.exceptionTranches ?? 0), 0);
    expect(exceptions).toBe(2);
  });
});

describe("lossRiskAbsent provenance is scoped to each year's sales", () => {
  it("a flagged lot sold in 2026 and an unflagged lot sold in 2027 give true-saisi then false-import", () => {
    const flaggedEarly = dossierRsu({ id: "F", shares: 1000, vestPricePerShare: 200, currentPricePerShare: 200, availableFromDate: "2026-01-01", lossRiskAbsent: true });
    const plainLate = dossierRsu({ id: "P", shares: 1000, vestPricePerShare: 200, currentPricePerShare: 200, availableFromDate: "2027-01-01" });
    const result = project([flaggedEarly, plainLate], rwParams({ horizonYears: 2, waitYears: 0 }), "regular");
    expect(row(result, 2026).d19?.lossRiskAbsent).toBe("true-saisi");
    expect(row(result, 2027).d19?.lossRiskAbsent).toBe("false-import");
  });
});

describe("RW-20 (what-if): the exception on a sale held over two years", () => {
  it("counts one exception, the whole gain goes to PFU, and no budget is used", () => {
    const flagged = dossierRsu({ id: "Q", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 220, availableFromDate: "2026-01-01", lossRiskAbsent: true });
    const unflagged = dossierRsu({ id: "Q", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 220, availableFromDate: "2026-01-01" });
    const withFlag = project([flagged], rwParams(), "waitLiquidateAll");
    const without = project([unflagged], rwParams(), "waitLiquidateAll");
    const display = row(withFlag, 2029).d19;
    expect(display).toMatchObject({ exceptionTranches: 1, lossRiskAbsent: "true-saisi", budgetUsed: 0, salaryGain: 0 });
    expect(display?.pfuGain).toBeCloseTo(40000, 2);
    expect(row(without, 2029).d19?.budgetUsed).toBeGreaterThan(0);
  });
});

describe("d19YearDisplay (direct)", () => {
  it("a year without sales: zero sums, no exception, basis acquisition", () => {
    const display = d19YearDisplay(input([Q2000.lot], [], ctx), 2026, resolve);
    expect(display).toEqual({
      salaryGain: 0, pfuGain: 0, budgetUsed: 0, exceptionTranches: 0, basis: "acquisition", lossRiskAbsent: "false-import",
    });
  });
});
