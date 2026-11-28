import { describe, expect, it } from "vitest";
import { applyRuleOverrides, rulesForYear } from "../config/resolveRules";
import type { ClientContext, EsppLot, RsuLot } from "../types/domain";
import { cehr, householdIncomeTax } from "./household";
import { CENTIME, CTX, ESPP_BASE, input, pfu, planYear, resolve, RULES, RSU_BASE } from "./fixtures";
import { simulatePlan } from "./simulate";

// D19 (rev 5.12): employee-share cession gains are salary by default (H21, H24).
describe("T8 ESPP discount 0: D19 default is salary", () => {
  const lot: EsppLot = {
    ...ESPP_BASE,
    shares: 1000,
    purchasePricePerShare: 100,
    marketValueAtPurchasePerShare: 100,
    purchaseDate: "2025-06-01",
    availableFromDate: "2025-06-01",
  };
  const sales = [{ lotId: "espp", saleDate: "2026-03-01", shares: 1000, salePricePerShare: 150 }];
  const plan = simulatePlan(input([lot], sales, { ...CTX, esppExcludedFromGrossIncome: true }), resolve);
  const y = planYear(plan, 2026).result;

  it("cession gain 50 000 is salary (budget 0): salary base 104 000, IR 17 136.53", () => {
    expect(y.cessionSalaryGain).toBeCloseTo(50000, CENTIME);
    expect(y.cessionPfuGain).toBeCloseTo(0, CENTIME);
    expect(y.salaryBase).toBeCloseTo(104000, CENTIME);
    expect(y.ir).toBeCloseTo(17136.53, CENTIME);
  });
  it("activity 9 850, PS 0, CEHR 0, carry 0", () => {
    expect(y.activityLevies).toBeCloseTo(9850, CENTIME);
    expect(y.ps).toBeCloseTo(0, CENTIME);
    expect(y.cehr).toBeCloseTo(0, CENTIME);
    expect(y.csgDeductibleCarry).toBeCloseTo(0, CENTIME);
  });
  it("total 26 986.53, net 123 013.47", () => {
    expect(y.totalTax).toBeCloseTo(26986.53, CENTIME);
    expect(y.netProceeds).toBeCloseTo(123013.47, CENTIME);
  });
});

describe("T9 CEHR for a couple (household tax and CEHR direct)", () => {
  it("household IR of 1 080 000 over 2 parts is 439 047.68", () => {
    const salary = 1200000 * (1 - RULES.incomeTax.flatProfessionalDeductionRate);
    expect(salary).toBeCloseTo(1080000, CENTIME);
    expect(householdIncomeTax(salary, 2, "couple", RULES)).toBeCloseTo(439047.68, CENTIME);
  });
  it("CEHR on RFR 1 200 000 is 23 000", () => {
    expect(cehr(1200000, "couple", RULES)).toBeCloseTo(23000, CENTIME);
  });
});

describe("T9 end-to-end couple through simulatePlan", () => {
  // No income in the horizon: the lot is fully sold before the simulation (soldShares = shares), so
  // it creates the horizon without any vest or sale income. A plan needs at least one event.
  const couple: ClientContext = {
    ...CTX,
    filingStatus: "couple",
    householdParts: 2,
    annualGrossIncome: 1200000,
  };
  const preSold: RsuLot = { ...RSU_BASE, soldShares: 1000 };
  const plan = simulatePlan(input([preSold], [], couple), resolve);

  it("CEHR is 23 000 on the 1 200 000 reference income", () => {
    expect(pfu(plan, 2026).cehr).toBeCloseTo(23000, CENTIME);
    expect(pfu(plan, 2026).referenceIncome).toBeCloseTo(1200000, CENTIME);
  });
  it("attributable IR is 0 (H12): no event changes the household tax", () => {
    expect(pfu(plan, 2026).ir).toBeCloseTo(0, CENTIME);
  });
});

describe("T10 family parts (no half-part cap, H14)", () => {
  it("2.5 parts, income 60 000 (taxable 54 000): 2 750", () => {
    expect(householdIncomeTax(54000, 2.5, "couple", RULES)).toBeCloseTo(2750, CENTIME);
  });
  it("2.5 parts, income 90 000 (taxable 81 000): 7 059.975 raw, shown as 7 059.98", () => {
    expect(householdIncomeTax(81000, 2.5, "couple", RULES)).toBeCloseTo(7059.975, 3);
  });
});

describe("T11 rules resolution (see config.test.ts for the full set)", () => {
  it("2025 request resolves to the 2026 ruleset, frozen and noRulesForYear", () => {
    expect(resolve(2025)).toMatchObject({ taxYear: 2026, frozenAssumption: true, noRulesForYear: true });
    expect(resolve(2026)).toMatchObject({ taxYear: 2026, frozenAssumption: false, noRulesForYear: false });
    expect(resolve(2027)).toMatchObject({ taxYear: 2026, frozenAssumption: true, noRulesForYear: false });
  });
  it("applyRuleOverrides leaves the base untouched", () => {
    const effective = applyRuleOverrides(RULES, { legalThreshold: 250000 });
    expect(effective.rules.legalThreshold).toBe(250000);
    expect(RULES.legalThreshold).toBe(300000);
  });
});

// T12 (rev 5.12): RSU qualified 1 000 sh, vest 100 (2023), sale 80 (2026-06-01);
// ESPP 1 000 sh, purchase 100 = MV 100 (2025-06-01), sale 150 (2026-03-01): cession gain 50 000, budget 0 -> salary.
describe("T12 two strategies, mixed events (D19 salary part + qualified RSU)", () => {
  const rsu: RsuLot = { ...RSU_BASE, vestDate: "2023-01-01", availableFromDate: "2023-01-01", grantDate: "2022-01-01", vestPricePerShare: 100 };
  const espp: EsppLot = {
    ...ESPP_BASE,
    shares: 1000,
    purchasePricePerShare: 100,
    marketValueAtPurchasePerShare: 100,
    purchaseDate: "2025-06-01",
    availableFromDate: "2025-06-01",
  };
  const lots = [rsu, espp];
  const sales = [
    { lotId: "espp", saleDate: "2026-03-01", shares: 1000, salePricePerShare: 150 },
    { lotId: "rsu", saleDate: "2026-06-01", shares: 1000, salePricePerShare: 80 },
  ];
  const context: ClientContext = { ...CTX, esppExcludedFromGrossIncome: true };

  it("realizedCap: total 58 266.53, net 171 733.47, carry 2 720", () => {
    const y = pfu(simulatePlan(input(lots, sales, context), resolve), 2026);
    expect(y.salaryBase).toBeCloseTo(104000, CENTIME);
    expect(y.householdTaxableBase).toBeCloseTo(144000, CENTIME);
    expect(y.ir).toBeCloseTo(33536.53, CENTIME);
    expect(y.ps).toBeCloseTo(14880, CENTIME);
    expect(y.activityLevies).toBeCloseTo(9850, CENTIME);
    expect(y.totalTax).toBeCloseTo(58266.53, CENTIME);
    expect(y.netProceeds).toBeCloseTo(171733.47, CENTIME);
    expect(y.csgDeductibleCarry).toBeCloseTo(2720, CENTIME);
  });

  it("vestBasis: loss -20 000 nets the salary part (30 000), total 53 946.53, net 176 053.47, carry 3 400", () => {
    const vest = applyRuleOverrides(RULES, { qualifiedPlan: { lossTreatment: "vestBasis" } }).rules;
    const resolveVest = (year: number) => rulesForYear([vest], year);
    const y = pfu(simulatePlan(input(lots, sales, context), resolveVest), 2026);
    expect(y.cessionSalaryGain).toBeCloseTo(30000, CENTIME);
    expect(y.salaryBase).toBeCloseTo(84000, CENTIME);
    expect(y.householdTaxableBase).toBeCloseTo(134000, CENTIME);
    expect(y.ir).toBeCloseTo(29436.53, CENTIME);
    expect(y.ps).toBeCloseTo(18600, CENTIME);
    expect(y.activityLevies).toBeCloseTo(5910, CENTIME);
    expect(y.totalTax).toBeCloseTo(53946.53, CENTIME);
    expect(y.netProceeds).toBeCloseTo(176053.47, CENTIME);
    expect(y.csgDeductibleCarry).toBeCloseTo(3400, CENTIME);
    expect(y.unusedLoss).toBeCloseTo(0, CENTIME);
  });
});

// T13 (rev 5.12): T1 lot; CSG carry 3 400 generated in 2026, applied in 2027 (N+1).
describe("T13 CSG deduction applied in N+1", () => {
  const lots: RsuLot[] = [RSU_BASE];
  const sales = [{ lotId: "rsu", saleDate: "2026-03-01", shares: 1000, salePricePerShare: 150 }];

  it("horizon 50 416.53: 2026 total 51 436.53, 2027 total -1 020 (3 400 x 0.30)", () => {
    const plan = simulatePlan(input(lots, sales), resolve);
    expect(planYear(plan, 2026).result.totalTax).toBeCloseTo(51436.53, CENTIME);
    expect(planYear(plan, 2026).result.csgDeductibleCarry).toBeCloseTo(3400, CENTIME);
    const y27 = planYear(plan, 2027).result;
    expect(y27.householdTaxableBase).toBeCloseTo(50600, CENTIME);
    expect(y27.totalTax).toBeCloseTo(-1020, CENTIME);
    expect(planYear(plan, 2026).result.totalTax + y27.totalTax).toBeCloseTo(50416.53, CENTIME);
  });

  it("timing none: 2027 total 0, horizon 51 436.53 (benefit of N+1 = 1 020)", () => {
    const none = applyRuleOverrides(RULES, { csgDeductible: { timing: "none" } }).rules;
    const plan = simulatePlan(input(lots, sales), (year) => rulesForYear([none], year));
    expect(planYear(plan, 2027).result.totalTax).toBeCloseTo(0, CENTIME);
    expect(planYear(plan, 2026).result.totalTax + planYear(plan, 2027).result.totalTax).toBeCloseTo(51436.53, CENTIME);
  });
});
