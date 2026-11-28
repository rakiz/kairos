import { describe, expect, it } from "vitest";
import type { EsppLot } from "../types/domain";
import { CENTIME, CTX, ESPP_BASE, input, planYear, resolve, RSU_BASE } from "./fixtures";
import { simulatePlan } from "./simulate";

// Shared lot: ESPP 1 000 sh, purchase 100, MV 110 -> discount 10 000 (payroll), financialPerformance 10 000,
// budget 3 x 10 000 = 30 000. Purchase 2025-06-01 is pre-horizon (B1).
const ESPP_110: EsppLot = {
  ...ESPP_BASE,
  shares: 1000,
  purchasePricePerShare: 100,
  marketValueAtPurchasePerShare: 110,
  purchaseDate: "2025-06-01",
  availableFromDate: "2025-06-01",
};

// T14 (rev 5.12): cession gain 90 000 split at the 3x budget boundary.
describe("T14 cession gain above 3x performance (split)", () => {
  const sales = [{ lotId: "espp", saleDate: "2026-03-01", shares: 1000, salePricePerShare: 200 }];
  const plan = simulatePlan(input([ESPP_110], sales, { ...CTX, esppExcludedFromGrossIncome: true }), resolve);
  const y = planYear(plan, 2026).result;

  it("PFU part 30 000, salary part 60 000", () => {
    expect(y.cessionPfuGain).toBeCloseTo(30000, CENTIME);
    expect(y.cessionSalaryGain).toBeCloseTo(60000, CENTIME);
  });
  it("salary base 114 000 (pre-horizon discount excluded), salary IR 21 236.53", () => {
    expect(y.salaryBase).toBeCloseTo(114000, CENTIME);
    expect(y.ir).toBeCloseTo(21236.53 + 3840, CENTIME);
  });
  it("PFU 3 840 + 5 580, activity 11 820, RFR 150 000, total 42 476.53, net 157 523.47", () => {
    expect(y.ps).toBeCloseTo(5580, CENTIME);
    expect(y.activityLevies).toBeCloseTo(11820, CENTIME);
    expect(y.referenceIncome).toBeCloseTo(150000, CENTIME);
    expect(y.cehr).toBeCloseTo(0, CENTIME);
    expect(y.totalTax).toBeCloseTo(42476.53, CENTIME);
    expect(y.netProceeds).toBeCloseTo(157523.47, CENTIME);
  });
});

// T15 (rev 5.12): exception (b) - no loss risk and held > 2 years: whole gain PFU, overrides the budget.
describe("T15 exception: no loss risk and held more than 2 years", () => {
  const lot: EsppLot = {
    ...ESPP_BASE,
    shares: 1000,
    purchasePricePerShare: 80,
    marketValueAtPurchasePerShare: 100,
    purchaseDate: "2023-01-01",
    availableFromDate: "2023-01-01",
    lossRiskAbsent: true,
  };
  const sales = [{ lotId: "espp", saleDate: "2026-06-01", shares: 1000, salePricePerShare: 200 }];
  const plan = simulatePlan(input([lot], sales, { ...CTX, esppExcludedFromGrossIncome: true }), resolve);
  const y = planYear(plan, 2026).result;

  it("whole gain 100 000 is PFU, no salary part", () => {
    expect(y.cessionPfuGain).toBeCloseTo(100000, CENTIME);
    expect(y.cessionSalaryGain).toBeCloseTo(0, CENTIME);
    expect(y.salaryBase).toBeCloseTo(54000, CENTIME);
  });
  it("IR 12 800, PS 18 600, activity 0, total 31 400, net 168 600", () => {
    expect(y.ir).toBeCloseTo(12800, CENTIME);
    expect(y.ps).toBeCloseTo(18600, CENTIME);
    expect(y.activityLevies).toBeCloseTo(0, CENTIME);
    expect(y.totalTax).toBeCloseTo(31400, CENTIME);
    expect(y.netProceeds).toBeCloseTo(168600, CENTIME);
  });
});

// T15b (rev 5.12): same lot without the exception: budget 60 000, rest salary. The exception is worth 8 356.53.
describe("T15b contrast: lossRiskAbsent false", () => {
  const lot: EsppLot = {
    ...ESPP_BASE,
    shares: 1000,
    purchasePricePerShare: 80,
    marketValueAtPurchasePerShare: 100,
    purchaseDate: "2023-01-01",
    availableFromDate: "2023-01-01",
  };
  const sales = [{ lotId: "espp", saleDate: "2026-06-01", shares: 1000, salePricePerShare: 200 }];
  const y = planYear(
    simulatePlan(input([lot], sales, { ...CTX, esppExcludedFromGrossIncome: true }), resolve),
    2026,
  ).result;

  it("PFU 60 000, salary 40 000, salary base 94 000", () => {
    expect(y.cessionPfuGain).toBeCloseTo(60000, CENTIME);
    expect(y.cessionSalaryGain).toBeCloseTo(40000, CENTIME);
    expect(y.salaryBase).toBeCloseTo(94000, CENTIME);
  });
  it("total 39 756.53, net 160 243.47; exception worth 8 356.53", () => {
    expect(y.totalTax).toBeCloseTo(39756.53, CENTIME);
    expect(y.netProceeds).toBeCloseTo(160243.47, CENTIME);
    expect(y.totalTax - 31400).toBeCloseTo(8356.53, CENTIME);
  });
});

// T16 (rev 5.12): two sales of one lot, the budget is consumed across years (H26, H29).
describe("T16 two sales of one lot, budget partly used", () => {
  const sales = [
    { lotId: "espp", saleDate: "2026-03-01", shares: 200, salePricePerShare: 200 },
    { lotId: "espp", saleDate: "2027-03-01", shares: 500, salePricePerShare: 200 },
  ];
  const plan = simulatePlan(input([ESPP_110], sales, { ...CTX, esppExcludedFromGrossIncome: true }), resolve);

  it("2026: gain 18 000 within budget 30 000 -> PFU; total 5 652, net 34 348", () => {
    const y = planYear(plan, 2026).result;
    expect(y.cessionPfuGain).toBeCloseTo(18000, CENTIME);
    expect(y.cessionSalaryGain).toBeCloseTo(0, CENTIME);
    expect(y.ir).toBeCloseTo(2304, CENTIME);
    expect(y.ps).toBeCloseTo(3348, CENTIME);
    expect(y.totalTax).toBeCloseTo(5652, CENTIME);
    expect(y.netProceeds).toBeCloseTo(34348, CENTIME);
  });

  it("2027: budget left 12 000 -> PFU 12 000, salary 33 000; total 20 435.53, net 79 564.47", () => {
    const y = planYear(plan, 2027).result;
    expect(y.cessionPfuGain).toBeCloseTo(12000, CENTIME);
    expect(y.cessionSalaryGain).toBeCloseTo(33000, CENTIME);
    expect(y.salaryBase).toBeCloseTo(87000, CENTIME);
    expect(y.ir).toBeCloseTo(10166.53 + 1536, CENTIME);
    expect(y.activityLevies).toBeCloseTo(6501, CENTIME);
    expect(y.totalTax).toBeCloseTo(20435.53, CENTIME);
    expect(y.netProceeds).toBeCloseTo(79564.47, CENTIME);
  });

  it("horizon total 26 087.53", () => {
    expect(planYear(plan, 2026).result.totalTax + planYear(plan, 2027).result.totalTax).toBeCloseTo(26087.53, CENTIME);
  });
});

// T1-option (rev 5.12, illustration): the PFU-eligible part under the BAREME option (B4, H27).
describe("T1 option BAREME on the PFU-eligible part", () => {
  const sales = [{ lotId: "rsu", saleDate: "2026-03-01", shares: 1000, salePricePerShare: 150 }];
  const ctx = { ...CTX, capitalGainsOptionByYear: { 2026: "BAREME" as const } };
  const plan = simulatePlan(input([RSU_BASE], sales, ctx), resolve);
  const y = planYear(plan, 2026).result;

  it("IR 37 636.53 (barème on 50 000, no flat tax), PS 27 900, total 65 536.53", () => {
    expect(y.regime).toBe("BAREME");
    expect(y.householdTaxableBase).toBeCloseTo(154000, CENTIME);
    expect(y.ir).toBeCloseTo(37636.53, CENTIME);
    expect(y.ps).toBeCloseTo(27900, CENTIME);
    expect(y.totalTax).toBeCloseTo(65536.53, CENTIME);
  });
  it("CSG carry 6 800 (qualified 50 000 + PFU-eligible 50 000)", () => {
    expect(y.csgDeductibleCarry).toBeCloseTo(6800, CENTIME);
  });
});
