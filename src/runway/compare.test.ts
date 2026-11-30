import { describe, expect, it } from "vitest";
import { resolve, RULES } from "../engine/fixtures";
import { runwayDefaultsOf } from "../config/resolveRules";
import { isRunwayError } from "./types";
import { compareStrategies, STRATEGIES } from "./compare";
import { dossierRsu, rwCtx, rwParams } from "./__fixtures__/rwFixtures";

const CADENCE = runwayDefaultsOf(RULES).refreshCadence;
const Q2000 = dossierRsu({ id: "Q", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200, availableFromDate: "2026-01-01" });

describe("compareStrategies (runway design §3.2)", () => {
  it("returns one result per strategy, in the UI order", () => {
    const results = compareStrategies([Q2000], rwParams(), RULES, rwCtx(), resolve, CADENCE);
    expect(results.map((result) => (isRunwayError(result) ? "error" : result.strategy))).toEqual([...STRATEGIES]);
  });

  it("RW-5 / RW-4 through the comparison: B2 blocks four years, B1 overshoots one year, regular has no overshoot", () => {
    const [regular, liquidate, capped] = compareStrategies([Q2000], rwParams(), RULES, rwCtx(), resolve, CADENCE);
    if (isRunwayError(regular) || isRunwayError(liquidate) || isRunwayError(capped)) throw new Error("unexpected FATAL");
    expect(regular.overshootYears).toBe(0);
    expect(liquidate.overshootYears).toBe(1);
    expect(capped.blockedYears).toBe(4);
  });

  it("a FATAL input gives the same error for every strategy", () => {
    const results = compareStrategies([Q2000], rwParams(), RULES, rwCtx({ annualGrossIncome: -1 }), resolve, CADENCE);
    expect(results.every((result) => isRunwayError(result))).toBe(true);
  });
});

