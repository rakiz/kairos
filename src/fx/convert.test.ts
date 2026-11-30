import { describe, expect, it } from "vitest";
import type { EsppLot, Lot, RsuLot } from "../types/domain";
import { requiredRateDates } from "./pairs";
import { type FxLookupFn, REASON_CONFLICT, REASON_D19_AMOUNT, REASON_D19_BUDGET, REASON_PENDING, REASON_UNAVAILABLE, convertAmount, toReportedLot } from "./convert";
import type { FxLookup } from "./store";
import type { FxRate } from "./types";

const TODAY = "2026-11-29";
const VEST = "2025-02-01";
const PURCHASE = "2025-06-30";
const RATE_VEST = 0.96219;
const RATE_TODAY = 0.91266;
const RATE_PURCHASE = 0.9;

const fxOf = (currency: string, date: string, rate: number): FxRate => ({
  currency,
  rate,
  requestedDate: date,
  effectiveDate: date,
  basis: "spotAtDate",
  source: "ecb",
  provenance: "fetched",
  provisional: false,
});

// Records each date asked for, so a test can compare the asked set with requiredRateDates (§8.6-h).
function table(entries: Record<string, FxLookup>, asked: string[] = []): FxLookupFn {
  return (_currency, date) => {
    asked.push(date);
    return entries[date] ?? { state: "unavailable", reason: "http-error" };
  };
}

const resolvedTable = (rates: Record<string, number>, asked?: string[]): FxLookupFn =>
  table(
    Object.fromEntries(
      Object.entries(rates).map(([date, rate]) => [date, { state: "resolved", fx: fxOf("USD", date, rate) }]),
    ),
    asked,
  );

const RSU_USD: RsuLot = {
  id: "rsu-usd", label: "RSU US", holder: "client", currency: "USD", kind: "RSU", shares: 300, soldShares: 0,
  availableFromDate: VEST, status: "vested", isQualified: true, grantDate: "2024-02-01", vestDate: VEST,
  ageDate: null, purchasePricePerShare: null, plannedSaleYear: null, vestPricePerShare: 70, currentPricePerShare: 95,
};

const ESPP_USD: EsppLot = {
  id: "espp-usd", label: "ESPP US", holder: "client", currency: "USD", kind: "ESPP", shares: 500, soldShares: 0,
  availableFromDate: PURCHASE, purchaseDate: PURCHASE, purchasePricePerShare: 85, marketValueAtPurchasePerShare: 100,
  offeringStartFmv: 90, discountTaxedViaPayroll: true, currentPricePerShare: 115,
};

const BOTH = { [VEST]: RATE_VEST, [TODAY]: RATE_TODAY };

describe("toReportedLot", () => {
  it("returns the same reference for an EUR lot and asks no rate (W9)", () => {
    const eur: Lot = { ...RSU_USD, currency: "EUR" };
    const asked: string[] = [];
    const view = toReportedLot(eur, resolvedTable(BOTH, asked), TODAY);
    expect(view).toEqual({ status: "converted", lot: eur, original: null, reason: null });
    expect(view.lot).toBe(eur);
    expect(asked).toEqual([]);
  });

  it("converts the demo USD RSU lot with the oracles of §8.6-a (intermediate values, numeric only)", () => {
    const view = toReportedLot(RSU_USD, resolvedTable(BOTH), TODAY);
    expect(view.status).toBe("converted");
    expect(view.reason).toBeNull();
    const eur = view.lot as RsuLot;
    expect(eur.currency).toBe("EUR");
    expect(eur.vestPricePerShare).toBeCloseTo(67.3533, 4);
    expect(eur.currentPricePerShare).toBeCloseTo(86.7027, 4);
    expect(eur.shares * eur.currentPricePerShare).toBeCloseTo(26010.81, 2);
    expect(eur.shares * eur.currentPricePerShare - eur.shares * eur.vestPricePerShare).toBeCloseTo(5804.82, 2);
    expect(view.original).toEqual({ currency: "USD", fx: [fxOf("USD", VEST, RATE_VEST), fxOf("USD", TODAY, RATE_TODAY)] });
  });

  it("keeps the raw store lot untouched", () => {
    const before = structuredClone(RSU_USD);
    toReportedLot(RSU_USD, resolvedTable(BOTH), TODAY);
    expect(RSU_USD).toEqual(before);
  });

  it("deduplicates a rate used for two fields in original.fx", () => {
    const sameDay: RsuLot = { ...RSU_USD, vestDate: TODAY };
    const view = toReportedLot(sameDay, resolvedTable({ [TODAY]: RATE_TODAY }), TODAY);
    expect(view.original?.fx).toHaveLength(1);
  });

  it("converts an ESPP lot with each field at its own date and nulls offeringStartFmv (§8.6-e)", () => {
    const view = toReportedLot(ESPP_USD, resolvedTable({ [PURCHASE]: RATE_PURCHASE, [TODAY]: RATE_TODAY }), TODAY);
    const eur = view.lot as EsppLot;
    expect(eur.currency).toBe("EUR");
    expect(eur.purchasePricePerShare).toBeCloseTo(76.5, 6);
    expect(eur.marketValueAtPurchasePerShare).toBeCloseTo(90, 6);
    expect(eur.currentPricePerShare).toBeCloseTo(104.9559, 4);
    expect(eur.offeringStartFmv).toBeNull();
    expect(ESPP_USD.offeringStartFmv).toBe(90);
  });

  it("excludes a lot with a missing rate with the reason 'taux indisponible', never 0 (C-6c)", () => {
    const view = toReportedLot(RSU_USD, resolvedTable({ [TODAY]: RATE_TODAY }), TODAY);
    expect(view).toEqual({ status: "excluded", lot: null, original: null, reason: REASON_UNAVAILABLE });
  });

  it("excludes with 'taux en conflit avec le cache' on a cache conflict (C-6c)", () => {
    const lookup = table({
      [VEST]: { state: "unavailable", reason: "cache-conflict" },
      [TODAY]: { state: "resolved", fx: fxOf("USD", TODAY, RATE_TODAY) },
    });
    expect(toReportedLot(RSU_USD, lookup, TODAY).reason).toBe(REASON_CONFLICT);
  });

  it("reports pending, not excluded, while a rate is awaited (D4, C-6g)", () => {
    const lookup = table({
      [VEST]: { state: "pending" },
      [TODAY]: { state: "resolved", fx: fxOf("USD", TODAY, RATE_TODAY) },
    });
    expect(toReportedLot(RSU_USD, lookup, TODAY)).toEqual({ status: "pending", lot: null, original: null, reason: REASON_PENDING });
  });

  it("excludes when one pair is unavailable and another pending: the terminal failure is visible (C-6g)", () => {
    const lookup = table({
      [VEST]: { state: "unavailable", reason: "offline" },
      [TODAY]: { state: "pending" },
    });
    expect(toReportedLot(RSU_USD, lookup, TODAY).status).toBe("excluded");
  });

  it("excludes a D19 amount without a date before any rate is asked (C-6d)", () => {
    const asked: string[] = [];
    const view = toReportedLot({ ...RSU_USD, financialPerformance: 120 }, resolvedTable(BOTH, asked), TODAY);
    expect(view).toEqual({ status: "excluded", lot: null, original: null, reason: REASON_D19_AMOUNT });
    expect(asked).toEqual([]);
  });

  it("excludes an ESPP lot with a non-zero D19 budget derived from USD prices (C-6d)", () => {
    const asked: string[] = [];
    const view = toReportedLot({ ...ESPP_USD, performanceBudgetConsumed: 40 }, resolvedTable(BOTH, asked), TODAY);
    expect(view.reason).toBe(REASON_D19_BUDGET);
    expect(asked).toEqual([]);
  });

  it("includes a lot whose performanceBudgetConsumed is zero (not a hard exclusion)", () => {
    expect(toReportedLot({ ...RSU_USD, performanceBudgetConsumed: 0 }, resolvedTable(BOTH), TODAY).status).toBe("converted");
  });

  it.each([
    ["RSU", RSU_USD],
    ["ESPP", ESPP_USD],
  ] as const)("asks lookup exactly the dates of requiredRateDates for a %s lot (C-6h)", (_kind, lot) => {
    const asked: string[] = [];
    toReportedLot(lot, resolvedTable({ [VEST]: RATE_VEST, [PURCHASE]: RATE_PURCHASE, [TODAY]: RATE_TODAY }, asked), TODAY);
    expect([...new Set(asked)].sort()).toEqual(requiredRateDates(lot, TODAY));
  });

  // §8.6-f: the money fields are read from domain.ts's types through `satisfies`, so adding a numeric money
  // field to RsuLot/EsppLot fails the typecheck here. The converter's own field list is not read.
  type NumericKeys<T> = { [K in keyof T]-?: T[K] extends number | null | undefined ? K : never }[keyof T];
  type MoneyRule = "vestDate" | "purchaseDate" | "today" | "nulled" | "excluded";
  type RsuMoneyField = Exclude<NumericKeys<RsuLot>, "shares" | "soldShares" | "plannedSaleYear">;
  type EsppMoneyField = Exclude<NumericKeys<EsppLot>, "shares" | "soldShares">;

  const RSU_MONEY = {
    purchasePricePerShare: "vestDate",
    vestPricePerShare: "vestDate",
    currentPricePerShare: "today",
    financialPerformance: "excluded",
    performanceBudgetConsumed: "excluded",
  } as const satisfies Record<RsuMoneyField, MoneyRule>;

  const ESPP_MONEY = {
    purchasePricePerShare: "purchaseDate",
    marketValueAtPurchasePerShare: "purchaseDate",
    offeringStartFmv: "nulled",
    currentPricePerShare: "today",
    financialPerformance: "excluded",
    performanceBudgetConsumed: "excluded",
  } as const satisfies Record<EsppMoneyField, MoneyRule>;

  it("covers every RSU money field of domain.ts: converted, nulled or excluded (§8.6-f)", () => {
    const rsu: RsuLot = { ...RSU_USD, purchasePricePerShare: 60 };
    const eur = toReportedLot(rsu, resolvedTable(BOTH), TODAY).lot as RsuLot;
    for (const field of Object.keys(RSU_MONEY) as (keyof typeof RSU_MONEY)[]) {
      if (RSU_MONEY[field] === "vestDate" || RSU_MONEY[field] === "today") {
        const value = rsu[field] as number;
        const factor = RSU_MONEY[field] === "vestDate" ? RATE_VEST : RATE_TODAY;
        expect(eur[field]).toBeCloseTo(value * factor, 9);
      }
    }
    expect(eur.financialPerformance ?? null).toBeNull();
  });

  it("covers every ESPP money field of domain.ts (§8.6-f)", () => {
    const eur = toReportedLot(ESPP_USD, resolvedTable({ [PURCHASE]: RATE_PURCHASE, [TODAY]: RATE_TODAY }), TODAY).lot as EsppLot;
    for (const field of Object.keys(ESPP_MONEY) as (keyof typeof ESPP_MONEY)[]) {
      if (ESPP_MONEY[field] === "nulled") expect(eur.offeringStartFmv).toBeNull();
    }
    expect(eur.performanceBudgetConsumed ?? 0).toBe(0);
  });
});

describe("convertAmount (import preview primitive)", () => {
  const rate: FxRate = { currency: "USD", rate: 0.5, requestedDate: VEST, effectiveDate: VEST, basis: "spotAtDate", source: "ecb", provenance: "fetched", provisional: false };

  it("converts a resolved amount at the rate it was looked up with", () => {
    expect(convertAmount(70, "USD", VEST, () => ({ state: "resolved", fx: rate }))).toEqual({ status: "converted", eur: 35, fx: rate, reason: null });
  });

  it("gives pending with no figure while the rate is not known", () => {
    expect(convertAmount(70, "USD", VEST, () => ({ state: "pending" }))).toEqual({ status: "pending", eur: null, fx: null, reason: REASON_PENDING });
  });

  it("gives excluded with its reason and no figure for a future date", () => {
    const result = convertAmount(70, "USD", "2099-01-01", () => ({ state: "unavailable", reason: "future-date" }));
    expect(result).toMatchObject({ status: "excluded", eur: null, fx: null, reason: "date future : taux non publié" });
  });
});
