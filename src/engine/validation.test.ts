import { describe, expect, it } from "vitest";
import { applyRuleOverrides, rulesForYear } from "../config/resolveRules";
import { RULESETS } from "../config/rulesets";
import type { SaleEvent, SimulationInput } from "../types/api";
import type { ClientContext, EsppLot, Lot, RsuLot } from "../types/domain";
import { validateSimulationInput } from "./validate";

const resolved = rulesForYear(RULESETS, 2026).rules;

const CONTEXT: ClientContext = {
  filingStatus: "single",
  householdParts: 1,
  annualGrossIncome: 60000,
  esppExcludedFromGrossIncome: false,
  realizedGains: [],
  otherInvestableAssets: 0,
  expectedStockGrowthPct: 0,
  yields: { securePct: 0.03, mediumPct: 0.05, riskyPct: 0.07 },
  capitalGainsOptionByYear: {},
};

const RSU: RsuLot = {
  id: "rsu", label: "RSU", holder: "client", currency: "EUR", kind: "RSU", status: "vested",
  isQualified: true, shares: 1000, soldShares: 0, availableFromDate: "2026-03-01",
  grantDate: "2025-03-01", vestDate: "2026-03-01", ageDate: null, purchasePricePerShare: null,
  plannedSaleYear: null, vestPricePerShare: 100, currentPricePerShare: 150,
};

const ESPP: EsppLot = {
  id: "espp", label: "ESPP", holder: "client", currency: "EUR", kind: "ESPP", shares: 500,
  soldShares: 0, availableFromDate: "2026-06-01", purchaseDate: "2026-06-01",
  purchasePricePerShare: 80, marketValueAtPurchasePerShare: 100, offeringStartFmv: null,
  discountTaxedViaPayroll: true, currentPricePerShare: 120,
};

const SALE: SaleEvent = { lotId: "rsu", saleDate: "2026-09-01", shares: 100, salePricePerShare: 150 };

function input(
  lots: readonly Lot[] = [RSU],
  sales: readonly SaleEvent[] = [SALE],
  context: Partial<ClientContext> = {},
): SimulationInput {
  return { lots, sales, context: { ...CONTEXT, ...context }, horizonStartYear: 2026 };
}

describe("validateSimulationInput (design §5.2)", () => {
  it("accepts a well-formed input", () => {
    expect(() => validateSimulationInput(input(), resolved)).not.toThrow();
  });

  it("accepts a partial pre-sale: 0 < soldShares < shares, sale of the remaining shares", () => {
    const lot = { ...RSU, soldShares: 300 };
    const sale = { ...SALE, shares: 700 };
    expect(() => validateSimulationInput(input([lot], [sale]), resolved)).not.toThrow();
  });

  it("rejects selling more than the remaining shares after a partial pre-sale", () => {
    const lot = { ...RSU, soldShares: 300 };
    const sale = { ...SALE, shares: 701 };
    expect(() => validateSimulationInput(input([lot], [sale]), resolved)).toThrow(/cumulative sales/);
  });

  it("rejects soldShares greater than shares", () => {
    const lot = { ...RSU, soldShares: 1001 };
    expect(() => validateSimulationInput(input([lot]), resolved)).toThrow(/soldShares/);
  });

  it("rejects a sale dated before availableFromDate", () => {
    const sale = { ...SALE, saleDate: "2026-01-15" };
    expect(() => validateSimulationInput(input([RSU], [sale]), resolved)).toThrow(/precedes availableFromDate/);
  });

  it("rejects a duplicate lot id", () => {
    expect(() => validateSimulationInput(input([RSU, { ...RSU }], []), resolved)).toThrow(/duplicate lot id "rsu"/);
  });

  it("rejects a sale of an unknown lot", () => {
    const sale = { ...SALE, lotId: "ghost" };
    expect(() => validateSimulationInput(input([RSU], [sale]), resolved)).toThrow(/unknown lot "ghost"/);
  });

  it("rejects cumulative sales above the shares still held", () => {
    const sales = [SALE, { ...SALE, shares: 950 }];
    expect(() => validateSimulationInput(input([RSU], sales), resolved)).toThrow(/cumulative sales/);
  });

  it("requires esppExcludedFromGrossIncome when a payroll-taxed ESPP lot exists", () => {
    const espp = [ESPP];
    expect(() => validateSimulationInput(input(espp, [], { esppExcludedFromGrossIncome: false }), resolved)).toThrow(
      /esppExcludedFromGrossIncome/,
    );
    expect(() => validateSimulationInput(input(espp, [], { esppExcludedFromGrossIncome: true }), resolved)).not.toThrow();
  });

  it("does not require the exclusion when the discount is not taxed via payroll", () => {
    const espp = [{ ...ESPP, discountTaxedViaPayroll: false }];
    expect(() => validateSimulationInput(input(espp, [], { esppExcludedFromGrossIncome: false }), resolved)).not.toThrow();
  });

  it("rejects householdParts below the filing minimum", () => {
    expect(() =>
      validateSimulationInput(input([RSU], [SALE], { filingStatus: "couple", householdParts: 1 }), resolved),
    ).toThrow(/householdParts must be >= 2/);
  });

  it("rejects householdParts that are not a multiple of partStep (0.5)", () => {
    expect(() => validateSimulationInput(input([RSU], [SALE], { householdParts: 1.25 }), resolved)).toThrow(
      /multiple of 0.5/,
    );
  });

  it("uses the partStep of the rules passed in: 0.25 rejects 1.1 with the 0.25 message", () => {
    const quarter = applyRuleOverrides(RULESETS[0], { incomeTax: { partStep: 0.25 } }).rules;
    expect(() => validateSimulationInput(input([RSU], [SALE], { householdParts: 1.1 }), quarter)).toThrow(
      /multiple of 0.25/,
    );
  });

  it("rejects a negative sale price", () => {
    const sale = { ...SALE, salePricePerShare: -1 };
    expect(() => validateSimulationInput(input([RSU], [sale]), resolved)).toThrow(/price must be finite/);
  });

  // Q2 (closed): availableFromDate is the sellable date and may follow vestDate / purchaseDate (blackout).
  it("accepts an RSU blackout: availableFromDate after vestDate (Q2)", () => {
    const lot = { ...RSU, availableFromDate: "2026-04-01" };
    expect(() => validateSimulationInput(input([lot], []), resolved)).not.toThrow();
  });

  it("accepts an ESPP blackout: availableFromDate after purchaseDate (Q2)", () => {
    const lot = { ...ESPP, availableFromDate: "2026-07-01" };
    expect(() => validateSimulationInput(input([lot], [], { esppExcludedFromGrossIncome: true }), resolved)).not.toThrow();
  });

  it("rejects an ISO-invalid grantDate on an RSU lot", () => {
    const lot = { ...RSU, grantDate: "2025-02-30" };
    expect(() => validateSimulationInput(input([lot], []), resolved)).toThrow(/dates must be ISO/);
  });

  it("rejects an ISO-invalid purchaseDate on an ESPP lot", () => {
    const lot = { ...ESPP, purchaseDate: "06/01/2026" };
    expect(() => validateSimulationInput(input([lot], [], { esppExcludedFromGrossIncome: true }), resolved)).toThrow(
      /dates must be ISO/,
    );
  });

  it("rejects a negative purchasePricePerShare on an RSU lot when it is set", () => {
    const lot = { ...RSU, purchasePricePerShare: -5 };
    expect(() => validateSimulationInput(input([lot], []), resolved)).toThrow(/prices must be finite/);
  });
});
