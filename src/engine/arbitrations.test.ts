import { describe, expect, it } from "vitest";
import { rulesForYear } from "../config/resolveRules";
import { RULESETS } from "../config/rulesets";
import type { SaleEvent } from "../types/api";
import { holdingExceeds, netCessionLoss, performanceBudgetLeft } from "./cession";
import { capRemainingFor } from "./gains";
import { applyRuleOverrides } from "../config/resolveRules";
import { CENTIME, CTX, input, planYear, resolve, RULES, RSU_BASE } from "./fixtures";
import { simulatePlan } from "./simulate";
import { validateSimulationInput } from "./validate";

const rules = rulesForYear(RULESETS, 2026).rules;

// Q2 (design-etrade-import §5.2): availableFromDate is the sellable date; the vest-year income keys on vestDate.
describe("Q2 availableFromDate after vesting is accepted; vest income on vestDate", () => {
  const lot = { ...RSU_BASE, shares: 1000, isQualified: false, vestDate: "2026-03-01", availableFromDate: "2026-09-01" };
  const sale: SaleEvent = { lotId: "rsu", saleDate: "2026-10-01", shares: 1000, salePricePerShare: 100 };

  it("validation accepts availableFromDate != vestDate", () => {
    expect(() => validateSimulationInput(input([lot], [sale]), rules)).not.toThrow();
  });
  it("the 2026 vest income (100 000 non-qualified) is taxed in 2026, the year of vestDate", () => {
    const plan = simulatePlan(input([lot], [sale]), resolve);
    expect(planYear(plan, 2026).result.salaryBase).toBeCloseTo((60000 + 100000) * 0.9, CENTIME);
  });
  it("a sale before availableFromDate is still rejected", () => {
    const early = { ...sale, saleDate: "2026-08-01" };
    expect(() => validateSimulationInput(input([lot], [early]), rules)).toThrow(/precedes availableFromDate/);
  });
});

// Q3: realizedGains is a table per sale year; each entry applies to its own year only (H15).
describe("Q3 realizedGains as a table per year", () => {
  it("only the entry of the requested year consumes the cap", () => {
    const ctx = {
      ...CTX,
      realizedGains: [
        { year: 2025, qualifiedGain: 100000, capitalGains: 0 },
        { year: 2026, qualifiedGain: 250000, capitalGains: 0 },
      ],
    };
    expect(capRemainingFor(2025, ctx, RULES)).toBeCloseTo(200000, CENTIME);
    expect(capRemainingFor(2026, ctx, RULES)).toBeCloseTo(50000, CENTIME);
    expect(capRemainingFor(2027, ctx, RULES)).toBeCloseTo(300000, CENTIME);
  });
});

// Knob socialLevies.qualifiedBase (H6, D15): both values must change the totals.
describe("knob socialLevies.qualifiedBase is live", () => {
  const sales = [{ lotId: "rsu", saleDate: "2026-03-01", shares: 1000, salePricePerShare: 150 }];
  const withBase = (qualifiedBase: "gross" | "afterAllowance") =>
    planYear(
      simulatePlan(
        input([RSU_BASE], sales),
        (year) => rulesForYear([applyRuleOverrides(RULES, { socialLevies: { qualifiedBase } }).rules], year),
      ),
      2026,
    ).result;

  it("gross: PS base = 100 000 x 18.6 % (PS 27 900 total with capital PS 9 300)", () => {
    expect(withBase("gross").ps).toBeCloseTo(27900, CENTIME);
  });
  it("afterAllowance: PS base = 50 000 x 18.6 % (PS 18 600 total), totals differ from gross by 9 300", () => {
    const gross = withBase("gross");
    const after = withBase("afterAllowance");
    expect(after.ps).toBeCloseTo(18600, CENTIME);
    expect(gross.totalTax - after.totalTax).toBeCloseTo(9300, CENTIME);
  });
});

// Q7: per-line fractional sales (finite > 0, 1e-6 tolerance on the aggregate); pre-horizon sales rejected.
describe("Q7 fractional sales", () => {
  const lot = { ...RSU_BASE, shares: 1000, isQualified: false, vestDate: "2024-01-01", availableFromDate: "2024-01-01" };

  it("three fractional lines summing to the held shares within 1e-6 are accepted", () => {
    const sales: SaleEvent[] = [
      { lotId: "rsu", saleDate: "2026-02-01", shares: 333.333333, salePricePerShare: 100 },
      { lotId: "rsu", saleDate: "2026-03-01", shares: 333.333333, salePricePerShare: 100 },
      { lotId: "rsu", saleDate: "2026-04-01", shares: 333.333334, salePricePerShare: 100 },
    ];
    expect(() => validateSimulationInput(input([lot], sales), rules)).not.toThrow();
  });
  it("an aggregate beyond the held shares (by more than 1e-6) is rejected", () => {
    const sales: SaleEvent[] = [
      { lotId: "rsu", saleDate: "2026-02-01", shares: 1000, salePricePerShare: 100 },
      { lotId: "rsu", saleDate: "2026-03-01", shares: 0.001, salePricePerShare: 100 },
    ];
    expect(() => validateSimulationInput(input([lot], sales), rules)).toThrow(/cumulative sales/);
  });
  it("a zero or negative sale is rejected", () => {
    const zero: SaleEvent[] = [{ lotId: "rsu", saleDate: "2026-02-01", shares: 0, salePricePerShare: 100 }];
    expect(() => validateSimulationInput(input([lot], zero), rules)).toThrow(/shares must be finite and > 0/);
  });
  it("a sale before horizonStartYear is rejected", () => {
    const early: SaleEvent[] = [{ lotId: "rsu", saleDate: "2025-06-01", shares: 10, salePricePerShare: 100 }];
    const old = { ...lot, availableFromDate: "2024-01-01", vestDate: "2024-01-01" };
    expect(() => validateSimulationInput({ ...input([old], early), horizonStartYear: 2026 }, rules)).toThrow(
      /precedes horizonStartYear/,
    );
  });
});

// D19 units: holding anniversary (29 Feb rule, H22), budget (H26, H29), year netting (H25).
describe("D19 helpers", () => {
  it("holding: strictly after the anniversary; 29 Feb anniversary is 28 Feb in non-leap years", () => {
    expect(holdingExceeds("2023-01-01", "2026-06-01", 2)).toBe(true);
    expect(holdingExceeds("2024-02-29", "2026-02-28", 2)).toBe(false);
    expect(holdingExceeds("2024-02-29", "2026-03-01", 2)).toBe(true);
    expect(holdingExceeds("2024-02-29", "2026-02-27", 2)).toBe(false);
    expect(holdingExceeds("2024-02-29", "2028-02-29", 2)).toBe(true);
    expect(holdingExceeds("2025-06-01", "2027-06-01", 2)).toBe(false);
  });
  it("budget left: multiple x performance x remaining share, minus pre-horizon and in-horizon consumption", () => {
    const lot = { ...RSU_BASE, shares: 1000, soldShares: 0, vestPricePerShare: 100 };
    expect(performanceBudgetLeft(lot, 0, rules)).toBeCloseTo(300000, CENTIME);
    expect(performanceBudgetLeft({ ...lot, soldShares: 500 }, 0, rules)).toBeCloseTo(150000, CENTIME);
    expect(performanceBudgetLeft({ ...lot, performanceBudgetConsumed: 40000 }, 10000, rules)).toBeCloseTo(250000, CENTIME);
    expect(performanceBudgetLeft(lot, 999999999, rules)).toBe(0);
  });
  it("loss netting: salary first, then PFU, residual to unusedLoss", () => {
    expect(netCessionLoss(50000, 0, 20000)).toEqual({ salaryGain: 30000, pfuGain: 0, unusedLoss: 0 });
    expect(netCessionLoss(10000, 30000, 25000)).toEqual({ salaryGain: 0, pfuGain: 15000, unusedLoss: 0 });
    expect(netCessionLoss(0, 5000, 20000)).toEqual({ salaryGain: 0, pfuGain: 0, unusedLoss: 15000 });
  });
});
