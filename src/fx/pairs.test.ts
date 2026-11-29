import { describe, expect, it } from "vitest";
import type { Lot } from "../types/domain";
import { requiredPairs, requiredRateDates } from "./pairs";

const TODAY = "2026-11-29";

const rsu = (over: Partial<Lot & { kind: "RSU" }> = {}): Lot =>
  ({
    kind: "RSU",
    currency: "USD",
    vestDate: "2025-02-01",
    shares: 300,
    soldShares: 0,
    status: "vested",
    currentPricePerShare: 95,
    ...over,
  }) as unknown as Lot;

const espp = (over: Partial<Lot & { kind: "ESPP" }> = {}): Lot =>
  ({
    kind: "ESPP",
    currency: "USD",
    purchaseDate: "2025-06-30",
    shares: 100,
    soldShares: 0,
    currentPricePerShare: 95,
    ...over,
  }) as unknown as Lot;

describe("requiredRateDates", () => {
  it("needs no rate for an EUR lot", () => {
    expect(requiredRateDates(rsu({ currency: "EUR" }), TODAY)).toEqual([]);
  });

  it("needs the vest date and today for a USD RSU lot", () => {
    expect(requiredRateDates(rsu(), TODAY)).toEqual(["2025-02-01", TODAY]);
  });

  it("needs the purchase date and today for a USD ESPP lot", () => {
    expect(requiredRateDates(espp(), TODAY)).toEqual(["2025-06-30", TODAY]);
  });

  it("needs no rate for a D19 amount without a date (excluded by the converter)", () => {
    expect(requiredRateDates(rsu({ financialPerformance: 1200 }), TODAY)).toEqual([]);
  });

  it("needs no rate for a non-zero D19 budget derived from USD prices (excluded)", () => {
    expect(requiredRateDates(espp({ performanceBudgetConsumed: 500 }), TODAY)).toEqual([]);
  });

  it("collapses the two dates when the acquisition date is today", () => {
    expect(requiredRateDates(rsu({ vestDate: TODAY }), TODAY)).toEqual([TODAY]);
  });
});

describe("requiredPairs", () => {
  it("deduplicates the pairs over the dossier", () => {
    const pairs = requiredPairs([rsu(), rsu({ shares: 10 }), espp(), rsu({ currency: "EUR" })], TODAY);
    expect(pairs).toEqual([
      { currency: "USD", requestedDate: "2025-02-01" },
      { currency: "USD", requestedDate: TODAY },
      { currency: "USD", requestedDate: "2025-06-30" },
    ]);
  });

  it("is empty for an all-EUR dossier", () => {
    expect(requiredPairs([rsu({ currency: "EUR" })], TODAY)).toEqual([]);
  });
});
