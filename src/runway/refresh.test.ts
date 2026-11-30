import { describe, expect, it } from "vitest";
import { input, pfu, resolve, RULES } from "../engine/fixtures";
import { simulatePlan } from "../engine/simulate";
import { runwayDefaultsOf } from "../config/resolveRules";
import { buildSchedule } from "./schedule";
import { refreshLots, refreshTranches } from "./refresh";
import type { RsuLot } from "../types/domain";
import type { EngineLot, RefreshInput, RunwayParams } from "./types";
import { rwCtx, rwParams, salesOf } from "./__fixtures__/rwFixtures";

const CADENCE = runwayDefaultsOf(RULES).refreshCadence;
// Refresh tranches are RSU lots by construction; the cast reads their dates.
const rsu = (entry: EngineLot): RsuLot => entry.lot as RsuLot;
const ctx = rwCtx();
// Grant 2027, A = 120 000, reference 200, growth 0 (runway design §9.2).
const GRANT_2027: RefreshInput = { annualGrantValueEur: 120000, referencePricePerShare: 200 };

function windowOf(refresh: RefreshInput, params: RunwayParams = rwParams({ refresh })) {
  return refreshLots(refresh, CADENCE, params, ctx);
}

// Sales of a set of engine lots, scheduled under the regular strategy, valued through the engine.
function acquisitionByYear(lots: ReturnType<typeof windowOf>["lots"], params: RunwayParams): Map<number, number> {
  const { tranches } = buildSchedule(lots, params, RULES, ctx, "regular");
  const plan = simulatePlan(input(lots.map((entry) => entry.lot), salesOf(tranches, lots), ctx), resolve);
  return new Map(plan.map((entry) => [entry.year, entry.result.acquisitionGain]));
}

describe("refreshTranches: the plan's cadence (RW-27)", () => {
  it("builds a cliff of 25 % then twelve quarterly tranches of 6.25 %", () => {
    const tranches = refreshTranches(2027, GRANT_2027, CADENCE, rwParams({ refresh: GRANT_2027 }), ctx);
    expect(tranches).toHaveLength(13);
    expect(tranches.map((entry) => rsu(entry).vestDate)).toEqual([
      "2028-06-15",
      "2028-09-15", "2028-12-15", "2029-03-15", "2029-06-15", "2029-09-15", "2029-12-15",
      "2030-03-15", "2030-06-15", "2030-09-15", "2030-12-15", "2031-03-15", "2031-06-15",
    ]);
    const shares = tranches.map((entry) => entry.lot.shares);
    expect(shares[0]).toBe(150);
    expect(shares.slice(1)).toEqual(Array(12).fill(37));
  });

  it("makes the last vest 48 months after the grant", () => {
    const tranches = refreshTranches(2027, GRANT_2027, CADENCE, rwParams({ refresh: GRANT_2027 }), ctx);
    expect(rsu(tranches[tranches.length - 1]).vestDate).toBe("2031-06-15");
  });
});

describe("refreshLots: shares, window and sellable dates (RW-6, RW-30, RW-24, RW-31)", () => {
  it("RW-6: 594 shares, an effective value of 118 800 against the typed 120 000", () => {
    const grant = refreshLots(GRANT_2027, CADENCE, rwParams({ refresh: GRANT_2027 }), ctx);
    const shares = grant.lots
      .filter((entry) => rsu(entry).grantDate === "2027-06-15")
      .reduce((sum, entry) => sum + entry.lot.shares, 0);
    expect(shares).toBe(594);
    expect(shares * 200).toBe(118800);
  });

  it("RW-30: every refresh tranche is sellable 365 days after its vest", () => {
    const { lots } = windowOf(GRANT_2027);
    const cliff = lots.find((entry) => entry.lot.id === "refresh:2027:0");
    expect(cliff && rsu(cliff).availableFromDate).toBe("2029-06-15");
    const last = lots.find((entry) => rsu(entry).vestDate === "2031-06-15");
    expect(last && rsu(last).availableFromDate).toBe("2032-06-14");
  });

  it("RW-24: the window models grants 2027 to 2030 and leaves 2031 out", () => {
    const plan = windowOf(GRANT_2027);
    expect(plan.modelledGrants).toEqual([2027, 2028, 2029, 2030]);
    expect(plan.unmodelledGrantsFrom).toBe(2031);
  });

  it("RW-31: a 9-year horizon shrinks the window to 2027-2029", () => {
    const params = rwParams({ refresh: GRANT_2027, horizonYears: 9 });
    const plan = refreshLots(GRANT_2027, CADENCE, params, ctx);
    expect(plan.modelledGrants).toEqual([2027, 2028, 2029]);
    expect(plan.unmodelledGrantsFrom).toBe(2030);
  });

  it("RW-7: a grant whose tranches all round to zero shares is flagged, not silent", () => {
    const small: RefreshInput = { annualGrantValueEur: 1000, referencePricePerShare: 300 };
    const plan = windowOf(small);
    expect(plan.grantsRoundedToZero).toEqual([2027, 2028, 2029, 2030]);
    expect(plan.lots).toEqual([]);
  });

  it("a zero annual value means no refresh: nothing modelled and nothing to flag", () => {
    const plan = windowOf({ annualGrantValueEur: 0, referencePricePerShare: 200 });
    expect(plan).toEqual({ lots: [], modelledGrants: [], unmodelledGrantsFrom: null, grantsRoundedToZero: [] });
    const unused = windowOf({ annualGrantValueEur: 0, referencePricePerShare: 0 });
    expect(unused.unmodelledGrantsFrom).toBeNull();
  });
});

describe("refresh sales through the engine (RW-6b, RW-21)", () => {
  it("RW-6b: one grant sells 224 / 148 / 148 / 74 shares, acquisition gain 44 800 / 29 600 / 29 600 / 14 800", () => {
    const params = rwParams({ refresh: GRANT_2027 });
    const lots = refreshLots(GRANT_2027, CADENCE, params, ctx).lots.filter((entry) => rsu(entry).grantDate === "2027-06-15");
    const { tranches } = buildSchedule(lots, params, RULES, ctx, "regular");
    const sharesByYear = (year: number): number =>
      tranches.filter((tranche) => tranche.year === year).reduce((sum, tranche) => sum + tranche.shares, 0);
    expect([2029, 2030, 2031, 2032].map(sharesByYear)).toEqual([224, 148, 148, 74]);
    const gains = acquisitionByYear(lots, params);
    expect([2029, 2030, 2031, 2032].map((year) => gains.get(year))).toEqual([44800, 29600, 29600, 14800]);
  });

  it("RW-21: four grants of the window sell 2 376 shares and an acquisition gain of 475 200 over 2029-2035", () => {
    const params = rwParams({ refresh: GRANT_2027 });
    const { lots } = refreshLots(GRANT_2027, CADENCE, params, ctx);
    const { tranches } = buildSchedule(lots, params, RULES, ctx, "regular");
    expect(tranches.reduce((sum, tranche) => sum + tranche.shares, 0)).toBe(2376);
    const gains = acquisitionByYear(lots, params);
    const byYear = [2029, 2030, 2031, 2032, 2033, 2034, 2035].map((year) => gains.get(year) ?? 0);
    expect(byYear).toEqual([44800, 74400, 104000, 118800, 74000, 44400, 14800]);
    expect(byYear.reduce((sum, value) => sum + value, 0)).toBeCloseTo(475200, 2);
  });

  it("RW-21: the engine span ends in 2036 and every row of 2026-2035 is computed", () => {
    const params = rwParams({ refresh: GRANT_2027 });
    const { lots } = refreshLots(GRANT_2027, CADENCE, params, ctx);
    const { tranches } = buildSchedule(lots, params, RULES, ctx, "regular");
    const plan = simulatePlan(input(lots.map((entry) => entry.lot), salesOf(tranches, lots), ctx), resolve);
    expect(plan.map((entry) => entry.year)).toEqual([2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036]);
    expect(pfu(plan, 2036).acquisitionGain).toBe(0);
  });
});
