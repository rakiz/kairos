import { describe, expect, it } from "vitest";
import { CENTIME, input, pfu, RSU_BASE, resolve } from "./fixtures";
import { simulatePlan } from "./simulate";

// Two qualified sales in the same year share the legal cap (D1). Each base is 200 000
// (1 000 shares at vest 200); the cap room is 300 000.
describe("two qualified sales in one year share the cap (D1)", () => {
  const lot = { ...RSU_BASE, shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200 };
  const sales = [
    { lotId: "rsu", saleDate: "2026-09-01", shares: 1000, salePricePerShare: 200 },
    { lotId: "rsu", saleDate: "2026-10-01", shares: 1000, salePricePerShare: 200 },
  ];
  const y = pfu(simulatePlan(input([lot], sales), resolve), 2026);

  it("consumes 300 000 under the cap and leaves 100 000 over it", () => {
    expect(y.acquisitionGain).toBeCloseTo(400000, CENTIME);
    expect(y.capConsumed).toBeCloseTo(300000, CENTIME);
  });
  it("taxes 150 000 (after the 50 % allowance) plus 144 000 salary: household base 294 000, IR 99 519.85", () => {
    expect(y.salaryBase).toBeCloseTo(144000, CENTIME);
    expect(y.householdTaxableBase).toBeCloseTo(294000, CENTIME);
    expect(y.ir).toBeCloseTo(99519.85, CENTIME);
  });
});

describe("simulatePlan entry point validates its input", () => {
  it("rejects an invalid input (soldShares above shares) before computing", () => {
    const bad = { ...RSU_BASE, soldShares: 1001 };
    expect(() => simulatePlan(input([bad], []), resolve)).toThrow(/soldShares/);
  });
});
