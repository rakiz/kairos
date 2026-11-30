import { describe, expect, it } from "vitest";
import { checkRunwayParams } from "./params";
import { rwParams } from "./__fixtures__/rwFixtures";

describe("checkRunwayParams", () => {
  it("accepts a zero-refresh session whose unused reference price is not positive", () => {
    const params = rwParams({ refresh: { annualGrantValueEur: 0, referencePricePerShare: 0 } });
    expect(() => checkRunwayParams(params)).not.toThrow();
  });

  it("requires a positive reference price once a refresh exists", () => {
    const params = rwParams({ refresh: { annualGrantValueEur: 120000, referencePricePerShare: 0 } });
    expect(() => checkRunwayParams(params)).toThrow(/referencePricePerShare/);
  });

  it("accepts a wait from 0 to horizon - 1", () => {
    expect(() => checkRunwayParams(rwParams({ horizonYears: 10, waitYears: 9 }))).not.toThrow();
    expect(() => checkRunwayParams(rwParams({ horizonYears: 1, waitYears: 0 }))).not.toThrow();
  });

  it("refuses a wait that reaches the horizon", () => {
    expect(() => checkRunwayParams(rwParams({ horizonYears: 10, waitYears: 10 }))).toThrow(/waitYears/);
    expect(() => checkRunwayParams(rwParams({ horizonYears: 1, waitYears: 1 }))).toThrow(/waitYears/);
  });

  it("refuses a negative or non-integer wait", () => {
    expect(() => checkRunwayParams(rwParams({ waitYears: -1 }))).toThrow(/waitYears/);
    expect(() => checkRunwayParams(rwParams({ waitYears: 1.5 }))).toThrow(/waitYears/);
  });
});
