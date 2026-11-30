import { describe, expect, it } from "vitest";
import { resolve, RULES } from "../engine/fixtures";
import { runwayDefaultsOf } from "../config/resolveRules";
import { adviceOf } from "./advice";
import { compareStrategies, STRATEGIES } from "./compare";
import { dossierRsu, rwCtx, rwParams } from "./__fixtures__/rwFixtures";

const CADENCE = runwayDefaultsOf(RULES).refreshCadence;
const Q2000 = dossierRsu({ id: "Q", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200, availableFromDate: "2026-01-01" });

describe("adviceOf (display only, RW-12)", () => {
  it("summarises each projected strategy and the starting holdings", () => {
    const results = compareStrategies([Q2000], rwParams(), RULES, rwCtx(), resolve, CADENCE);
    const advice = adviceOf(results, [Q2000]);
    expect(advice.lines.map((line) => line.strategy)).toEqual([...STRATEGIES]);
    expect(advice.heldSharesAtStart).toBe(2000);
    expect(advice.errors).toEqual([]);
  });

  it("collects the FATAL messages of the strategies that did not project", () => {
    const results = compareStrategies([Q2000], rwParams(), RULES, rwCtx({ annualGrossIncome: -1 }), resolve, CADENCE);
    const advice = adviceOf(results, [Q2000]);
    expect(advice.lines).toEqual([]);
    expect(advice.errors).toHaveLength(3);
  });
});
