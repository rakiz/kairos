import { describe, expect, it } from "vitest";
import type { ClientContext } from "../types/domain";
import { capRemainingFor, splitAgainstCap } from "./gains";
import { CENTIME, CTX, ESPP_BASE, input, pfu, planYear, RSU_BASE, resolve, RULES } from "./fixtures";
import { simulatePlan } from "./simulate";

describe("T1 qualified RSU under the cap (PFU)", () => {
  const plan = simulatePlan(
    input([RSU_BASE], [{ lotId: "rsu", saleDate: "2026-09-01", shares: 1000, salePricePerShare: 150 }]),
    resolve,
  );
  const y = pfu(plan, 2026);

  it("income tax 23 536.53 and PS 27 900", () => {
    expect(y.ir).toBeCloseTo(23536.53, CENTIME);
    expect(y.ps).toBeCloseTo(27900, CENTIME);
  });
  it("total 51 436.53, no CEHR, net 98 563.47", () => {
    expect(y.cehr).toBeCloseTo(0, CENTIME);
    expect(y.totalTax).toBeCloseTo(51436.53, CENTIME);
    expect(y.netProceeds).toBeCloseTo(98563.47, CENTIME);
  });
  it("CSG deduction 3 400 generated in 2026, applied in 2027", () => {
    expect(y.csgDeductibleCarry).toBeCloseTo(3400, CENTIME);
    expect(pfu(plan, 2027).householdTaxableBase).toBeCloseTo(50600, CENTIME);
  });
});

describe("T2 cap overflow (salary regime)", () => {
  const plan = simulatePlan(
    input(
      [{ ...RSU_BASE, shares: 4000 }],
      [{ lotId: "rsu", saleDate: "2026-09-01", shares: 4000, salePricePerShare: 100 }],
    ),
    resolve,
  );
  const y = pfu(plan, 2026);

  it("household base 294 000, IR 99 519.85", () => {
    expect(y.salaryBase).toBeCloseTo(144000, CENTIME);
    expect(y.householdTaxableBase).toBeCloseTo(294000, CENTIME);
    expect(y.ir).toBeCloseTo(99519.85, CENTIME);
  });
  it("PS 55 800, activity 19 700, CEHR 6 300", () => {
    expect(y.ps).toBeCloseTo(55800, CENTIME);
    expect(y.activityLevies).toBeCloseTo(19700, CENTIME);
    expect(y.cehr).toBeCloseTo(6300, CENTIME);
  });
  it("total 181 319.85, net 218 680.15, carry 17 000", () => {
    expect(y.totalTax).toBeCloseTo(181319.85, CENTIME);
    expect(y.netProceeds).toBeCloseTo(218680.15, CENTIME);
    expect(y.csgDeductibleCarry).toBeCloseTo(17000, CENTIME);
  });
});

describe("T3 cap already consumed (unit)", () => {
  it("splits 100 000 with 50 000 of room into 50 000 under and 50 000 over, taxable 25 000", () => {
    const ctx: ClientContext = {
      ...CTX,
      realizedGains: [{ year: 2026, qualifiedGain: 250000, capitalGains: 0 }],
    };
    const room = capRemainingFor(2026, ctx, RULES);
    expect(room).toBeCloseTo(50000, CENTIME);
    const split = splitAgainstCap(100000, room, RULES.qualifiedPlan.allowanceRate);
    expect(split.withinCapGross).toBeCloseTo(50000, CENTIME);
    expect(split.overCapGross).toBeCloseTo(50000, CENTIME);
    expect(split.withinCapTaxable).toBeCloseTo(25000, CENTIME);
  });
});

describe("T4 non-qualified RSU (vest 2026, sale 2027)", () => {
  const plan = simulatePlan(
    input(
      [{ ...RSU_BASE, isQualified: false }],
      [{ lotId: "rsu", saleDate: "2027-06-01", shares: 1000, salePricePerShare: 150 }],
    ),
    resolve,
  );

  it("2026: vest is salary, IR 33 536.53, activity 9 700, total 43 236.53", () => {
    const y = pfu(plan, 2026);
    expect(y.salaryBase).toBeCloseTo(144000, CENTIME);
    expect(y.ir).toBeCloseTo(33536.53, CENTIME);
    expect(y.activityLevies).toBeCloseTo(9700, CENTIME);
    expect(y.totalTax).toBeCloseTo(43236.53, CENTIME);
    expect(y.csgDeductibleCarry).toBeCloseTo(0, CENTIME);
  });
  it("2027: capital 50 000 under PFU, total 15 700", () => {
    const y = pfu(plan, 2027);
    expect(y.ir).toBeCloseTo(6400, CENTIME);
    expect(y.ps).toBeCloseTo(9300, CENTIME);
    expect(y.totalTax).toBeCloseTo(15700, CENTIME);
  });
  it("sum over both years 58 936.53", () => {
    expect(pfu(plan, 2026).totalTax + pfu(plan, 2027).totalTax).toBeCloseTo(58936.53, CENTIME);
  });
});

describe("T5 ESPP discount taxed via payroll", () => {
  const plan = simulatePlan(
    input(
      [ESPP_BASE],
      [{ lotId: "espp", saleDate: "2027-06-01", shares: 500, salePricePerShare: 120 }],
      { ...CTX, esppExcludedFromGrossIncome: true },
    ),
    resolve,
  );

  it("2026: discount 10 000 in salary base, IR 3 000, no levy", () => {
    const y = pfu(plan, 2026);
    expect(y.salaryBase).toBeCloseTo(64000, CENTIME);
    expect(y.ir).toBeCloseTo(3000, CENTIME);
    expect(y.activityLevies).toBeCloseTo(0, CENTIME);
    expect(y.totalTax).toBeCloseTo(3000, CENTIME);
  });
  it("2027: capital 10 000 under PFU, total 3 140; horizon 6 140", () => {
    expect(pfu(plan, 2027).totalTax).toBeCloseTo(3140, CENTIME);
    expect(pfu(plan, 2026).totalTax + pfu(plan, 2027).totalTax).toBeCloseTo(6140, CENTIME);
  });
});

describe("T6 ESPP discount not taxed via payroll", () => {
  const plan = simulatePlan(
    input(
      [{ ...ESPP_BASE, discountTaxedViaPayroll: false }],
      [{ lotId: "espp", saleDate: "2027-06-01", shares: 500, salePricePerShare: 120 }],
    ),
    resolve,
  );

  it("2026: discount in CSG/CRDS base, activity 970, total 3 970", () => {
    const y = pfu(plan, 2026);
    expect(y.ir).toBeCloseTo(3000, CENTIME);
    expect(y.activityLevies).toBeCloseTo(970, CENTIME);
    expect(y.totalTax).toBeCloseTo(3970, CENTIME);
  });
  it("horizon total 7 110 (delta 970 versus T5)", () => {
    const horizon = pfu(plan, 2026).totalTax + pfu(plan, 2027).totalTax;
    expect(horizon).toBeCloseTo(7110, CENTIME);
    expect(horizon - 6140).toBeCloseTo(970, CENTIME);
  });
});

describe("T7 loss on a qualified lot (realizedCap)", () => {
  const plan = simulatePlan(
    input([RSU_BASE], [{ lotId: "rsu", saleDate: "2026-09-01", shares: 1000, salePricePerShare: 80 }]),
    resolve,
  );
  const y = pfu(plan, 2026);

  it("base 80 000, taxable 40 000, household base 94 000", () => {
    expect(y.householdTaxableBase).toBeCloseTo(94000, CENTIME);
    expect(y.ps).toBeCloseTo(14880, CENTIME);
    expect(y.ir).toBeCloseTo(13036.53, CENTIME);
  });
  it("total 27 916.53, net 52 083.47, no unused loss, carry 2 720", () => {
    expect(y.totalTax).toBeCloseTo(27916.53, CENTIME);
    expect(y.netProceeds).toBeCloseTo(52083.47, CENTIME);
    expect(y.unusedLoss).toBeCloseTo(0, CENTIME);
    expect(y.csgDeductibleCarry).toBeCloseTo(2720, CENTIME);
  });
});

describe("D16 remaining shares drive vest-year income (shares - soldShares)", () => {
  it("non-qualified RSU: 1 000 shares, 300 sold before the horizon, vest 100 -> base 117 000", () => {
    const lot = { ...RSU_BASE, isQualified: false, soldShares: 300 };
    const plan = simulatePlan(input([lot], []), resolve);
    // (60 000 + 700 x 100) x 0.9 = 117 000
    expect(pfu(plan, 2026).salaryBase).toBeCloseTo(117000, CENTIME);
  });
  it("ESPP payroll discount: 1 000 shares, 300 sold, (100 - 80) x 700 = 14 000 in the salary base", () => {
    const lot = { ...ESPP_BASE, shares: 1000, soldShares: 300 };
    const plan = simulatePlan(input([lot], [], { ...CTX, esppExcludedFromGrossIncome: true }), resolve);
    // 54 000 + 14 000
    expect(planYear(plan, 2026).result.salaryBase).toBeCloseTo(68000, CENTIME);
  });
});

