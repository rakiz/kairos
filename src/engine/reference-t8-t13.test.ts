import { describe, expect, it } from "vitest";
import { applyRuleOverrides, rulesForYear } from "../config/resolveRules";
import type { ResolvedYearRules } from "../types/api";
import type { ClientContext, EsppLot, RsuLot } from "../types/domain";
import { cehr, householdIncomeTax } from "./household";
import { CENTIME, CTX, ESPP_BASE, input, pfu, planYear, resolve, RULES, RSU_BASE } from "./fixtures";
import { simulatePlan } from "./simulate";

describe("T8 barème versus PFU, same year", () => {
  const lots = [{ ...ESPP_BASE, shares: 1000, purchasePricePerShare: 100, discountTaxedViaPayroll: true }];
  const sales = [{ lotId: "espp", saleDate: "2026-09-01", shares: 1000, salePricePerShare: 150 }];
  const plan = simulatePlan(input(lots, sales, { ...CTX, esppExcludedFromGrossIncome: true }), resolve);
  const y = planYear(plan, 2026);

  it("PFU total 15 700, no carry", () => {
    expect(y.byRegime.PFU.ir).toBeCloseTo(6400, CENTIME);
    expect(y.byRegime.PFU.ps).toBeCloseTo(9300, CENTIME);
    expect(y.byRegime.PFU.totalTax).toBeCloseTo(15700, CENTIME);
    expect(y.byRegime.PFU.csgDeductibleCarry).toBeCloseTo(0, CENTIME);
  });
  it("BAREME total 26 436.53, carry 3 400 generated", () => {
    expect(y.byRegime.BAREME.householdTaxableBase).toBeCloseTo(104000, CENTIME);
    expect(y.byRegime.BAREME.ir).toBeCloseTo(17136.53, CENTIME);
    expect(y.byRegime.BAREME.totalTax).toBeCloseTo(26436.53, CENTIME);
    expect(y.byRegime.BAREME.csgDeductibleCarry).toBeCloseTo(3400, CENTIME);
  });
  it("delta BAREME minus PFU in 2026 is 10 736.53", () => {
    expect(y.byRegime.BAREME.totalTax - y.byRegime.PFU.totalTax).toBeCloseTo(10736.53, CENTIME);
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

describe("T12 two strategies, mixed events", () => {
  const lots: (RsuLot | EsppLot)[] = [
    RSU_BASE,
    { ...ESPP_BASE, shares: 1000, purchasePricePerShare: 100, marketValueAtPurchasePerShare: 100, discountTaxedViaPayroll: true },
  ];
  const sales = [
    { lotId: "rsu", saleDate: "2026-09-01", shares: 1000, salePricePerShare: 80 },
    { lotId: "espp", saleDate: "2026-10-01", shares: 1000, salePricePerShare: 150 },
  ];
  const context: ClientContext = { ...CTX, esppExcludedFromGrossIncome: true };

  it("realizedCap: total 43 616.53, net 186 383.47, carry 2 720", () => {
    const y = pfu(simulatePlan(input(lots, sales, context), resolve), 2026);
    expect(y.ir).toBeCloseTo(19436.53, CENTIME);
    expect(y.ps).toBeCloseTo(24180, CENTIME);
    expect(y.totalTax).toBeCloseTo(43616.53, CENTIME);
    expect(y.netProceeds).toBeCloseTo(186383.47, CENTIME);
    expect(y.csgDeductibleCarry).toBeCloseTo(2720, CENTIME);
  });

  it("vestBasis: total 45 156.53, net 184 843.47, carry 3 400, netted loss leaves unusedLoss 0", () => {
    const vest = applyRuleOverrides(RULES, { qualifiedPlan: { lossTreatment: "vestBasis" } }).rules;
    const resolveVest = (year: number): ResolvedYearRules => rulesForYear([vest], year);
    const y = pfu(simulatePlan(input(lots, sales, context), resolveVest), 2026);
    expect(y.ir).toBeCloseTo(20976.53, CENTIME);
    expect(y.ps).toBeCloseTo(24180, CENTIME);
    expect(y.totalTax).toBeCloseTo(45156.53, CENTIME);
    expect(y.netProceeds).toBeCloseTo(184843.47, CENTIME);
    expect(y.csgDeductibleCarry).toBeCloseTo(3400, CENTIME);
    expect(y.unusedLoss).toBeCloseTo(0, CENTIME);
  });
});

describe("T13 CSG deduction applied in N+1", () => {
  const lots: (RsuLot | EsppLot)[] = [
    { ...ESPP_BASE, shares: 1000, purchasePricePerShare: 100, marketValueAtPurchasePerShare: 100, discountTaxedViaPayroll: true },
  ];
  const sales = [{ lotId: "espp", saleDate: "2026-09-01", shares: 1000, salePricePerShare: 150 }];
  const context: ClientContext = { ...CTX, esppExcludedFromGrossIncome: true };

  it("BAREME path: 2026 total 26 436.53, 2027 total -1 020, horizon 25 416.53", () => {
    const plan = simulatePlan(
      input(lots, sales, { ...context, regimeByYear: { 2026: "BAREME", 2027: "BAREME" } }),
      resolve,
    );
    const y26 = planYear(plan, 2026).byRegime.BAREME;
    const y27 = planYear(plan, 2027).byRegime.BAREME;
    expect(y26.totalTax).toBeCloseTo(26436.53, CENTIME);
    expect(y26.csgDeductibleCarry).toBeCloseTo(3400, CENTIME);
    expect(y27.csgCarryIn).toBeCloseTo(3400, CENTIME);
    expect(y27.householdTaxableBase).toBeCloseTo(50600, CENTIME);
    expect(y27.totalTax).toBeCloseTo(-1020, CENTIME);
    expect(y26.totalTax + y27.totalTax).toBeCloseTo(25416.53, CENTIME);
  });

  it("PFU path: horizon 15 700, 2027 total 0, difference 9 716.53 against the BAREME path", () => {
    const pfuPlan = simulatePlan(input(lots, sales, context), resolve);
    const pfuHorizon = pfu(pfuPlan, 2026).totalTax + pfu(pfuPlan, 2027).totalTax;
    expect(pfuHorizon).toBeCloseTo(15700, CENTIME);
    expect(pfu(pfuPlan, 2027).totalTax).toBeCloseTo(0, CENTIME);
    const baremePlan = simulatePlan(
      input(lots, sales, { ...context, regimeByYear: { 2026: "BAREME", 2027: "BAREME" } }),
      resolve,
    );
    const baremeHorizon =
      planYear(baremePlan, 2026).byRegime.BAREME.totalTax + planYear(baremePlan, 2027).byRegime.BAREME.totalTax;
    expect(baremeHorizon - pfuHorizon).toBeCloseTo(9716.53, CENTIME);
  });
});
