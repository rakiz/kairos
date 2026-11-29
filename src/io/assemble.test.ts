import { describe, expect, it } from "vitest";
import { RULES } from "../data/defaults";
import type { RsuLot } from "../types/domain";
import type { EtradeImportResult, ParsedEsppLot, ParsedRsuLot, Tracked } from "./etrade";
import {
  assembleEtradeImport,
  canCommit,
  committedLots,
  nonSimulableLots,
  performanceBudgetConsumedOf,
  type ManualInputs,
} from "./assemble";

function tracked<T>(value: T | null, status: Tracked<T>["status"] = "imported", proposal: T | null = null): Tracked<T> {
  return { value, proposal, status, source: "fabricated" };
}

function rsu(overrides: Partial<ParsedRsuLot> = {}): ParsedRsuLot {
  return {
    grantNumber: "G-100",
    vestDate: "2024-03-01",
    shares: 100,
    soldBeforeHorizon: 0,
    sellableFromDate: tracked("2024-03-02"),
    vestPricePerShare: tracked(10),
    grantDate: tracked("2023-03-01"),
    currentPricePerShare: tracked(20, "derived"),
    isQualified: tracked<boolean>(null, "manual-required"),
    status: "vested",
    ...overrides,
  };
}

function espp(overrides: Partial<ParsedEsppLot> = {}): ParsedEsppLot {
  return {
    purchaseDate: "2025-06-30",
    shares: 40,
    soldBeforeHorizon: 0,
    sellableFromDate: tracked("2025-07-01"),
    purchasePricePerShare: tracked(15),
    marketValueAtPurchasePerShare: tracked(18),
    offeringStartFmv: tracked(17),
    discountTaxedViaPayroll: tracked(true, "derived"),
    ...overrides,
  };
}

function result(overrides: Partial<EtradeImportResult> = {}): EtradeImportResult {
  return {
    horizonStartYear: 2026,
    accountPricePerShare: tracked(20, "derived"),
    rsuLots: [rsu()],
    esppLots: [espp()],
    sales: [],
    preHorizonSales: [],
    residuals: [],
    realizedGains: [],
    rejected: [],
    checks: [],
    conflicts: [],
    dropped: [],
    ...overrides,
  };
}

const COMPLETE_MANUAL: ManualInputs = { isQualified: { "G-100": true } };
const assemble = (mapped: EtradeImportResult, manual: ManualInputs) => assembleEtradeImport(mapped, manual, RULES);

function priced(shares: number, saleDate: string, price: number, lotKey = "G-100:2024-03-01") {
  return { lotKey, saleDate, shares, salePricePerShare: tracked(price) };
}
describe("assembleEtradeImport: values", () => {
  it("builds RSU and ESPP lots with the §7.2 identities and fields", () => {
    const assembled = assemble(result(), COMPLETE_MANUAL);
    const [rsuEntry, esppEntry] = assembled.lots;
    expect(rsuEntry.lot).toMatchObject({
      id: "G-100:2024-03-01",
      label: "G-100",
      kind: "RSU",
      currency: "USD",
      shares: 100,
      soldShares: 0,
      availableFromDate: "2024-03-02",
      vestPricePerShare: 10,
      currentPricePerShare: 20,
      isQualified: true,
      ageDate: null,
      purchasePricePerShare: null,
      plannedSaleYear: null,
      financialPerformance: null,
      lossRiskAbsent: false,
    });
    expect(esppEntry.lot).toMatchObject({
      id: "ESPP:2025-06-30",
      kind: "ESPP",
      purchaseDate: "2025-06-30",
      availableFromDate: "2025-07-01",
      discountTaxedViaPayroll: true,
      currentPricePerShare: 20,
    });
    expect(rsuEntry.currencyFlag).toBe(true);
    expect(assembled.esppExcludedFromGrossIncome).toBe(true);
  });

  it("is deterministic and keeps ids stable across runs", () => {
    const first = assemble(result(), COMPLETE_MANUAL).lots.map((entry) => entry.lot.id);
    const second = assemble(result(), COMPLETE_MANUAL).lots.map((entry) => entry.lot.id);
    expect(second).toEqual(first);
  });

  it("carries the priced sales and the realized-gain entries of the mapper result", () => {
    const assembled = assemble(
      result({
        sales: [{ lotKey: "G-100:2024-03-01", saleDate: "2026-05-10", shares: 10, salePricePerShare: tracked(25) }],
        realizedGains: [
          {
            year: 2025,
            qualifiedGain: tracked(500, "derived"),
            capitalGains: tracked<number>(null, "manual-required"),
            complete: true,
          },
        ],
      }),
      { ...COMPLETE_MANUAL, capitalGainsByYear: { 2025: 0 } },
    );
    expect(assembled.sales).toEqual([
      { lotId: "G-100:2024-03-01", saleDate: "2026-05-10", shares: 10, salePricePerShare: 25 },
    ]);
    expect(assembled.realizedGains).toEqual([
      { year: 2025, qualifiedGain: 500, capitalGains: 0, complete: true, acknowledged: false },
    ]);
    expect(canCommit(assembled)).toBe(true);
  });
});

describe("assembleEtradeImport: blocking gaps", () => {
  it("blocks on isQualified per grant until set", () => {
    const assembled = assemble(result(), {});
    expect(assembled.pending).toContainEqual({ subject: "G-100:2024-03-01", field: "isQualified", blocking: true });
    expect(canCommit(assembled)).toBe(false);
  });

  it("blocks an unvested vest price until the proposal is accepted or edited", () => {
    const unvested = rsu({
      status: "unvested",
      vestPricePerShare: tracked(null, "manual-required", 19),
      currentPricePerShare: tracked(19, "derived"),
    });
    const blocked = assemble(result({ rsuLots: [unvested], esppLots: [] }), COMPLETE_MANUAL);
    expect(blocked.pending).toContainEqual({ subject: "G-100:2024-03-01", field: "vestPricePerShare", blocking: true });
    const accepted = assemble(result({ rsuLots: [unvested], esppLots: [] }), {
      ...COMPLETE_MANUAL,
      vestPriceByLot: { "G-100:2024-03-01": 19 },
    });
    expect(accepted.lots[0].lot).toMatchObject({ status: "unvested", vestPricePerShare: 19 });
    expect(canCommit(accepted)).toBe(true);
  });

  it("blocks a missing sellable date and accepts it once entered", () => {
    const missing = rsu({ sellableFromDate: tracked<string>(null, "manual-required") });
    const blocked = assemble(result({ rsuLots: [missing], esppLots: [] }), COMPLETE_MANUAL);
    expect(canCommit(blocked)).toBe(false);
    const entered = assemble(result({ rsuLots: [missing], esppLots: [] }), {
      ...COMPLETE_MANUAL,
      sellableFromByLot: { "G-100:2024-03-01": "2024-04-01" },
    });
    expect(entered.lots[0].lot.availableFromDate).toBe("2024-04-01");
    expect(canCommit(entered)).toBe(true);
  });

  it("blocks a post-horizon residual sale with no price", () => {
    const sale = { lotKey: "G-100:2024-03-01", saleDate: "2026-09-01", shares: 5, salePricePerShare: tracked<number>(null, "manual-required") };
    const blocked = assemble(result({ sales: [sale] }), COMPLETE_MANUAL);
    expect(canCommit(blocked)).toBe(false);
    const priced = assemble(result({ sales: [sale] }), {
      ...COMPLETE_MANUAL,
      residualSalePrice: { "G-100:2024-03-01|2026-09-01": 30 },
    });
    expect(priced.sales[0].salePricePerShare).toBe(30);
    expect(canCommit(priced)).toBe(true);
  });

  it("blocks an incomplete year until it is acknowledged and given a capital-gains entry", () => {
    const incomplete = result({
      realizedGains: [
        { year: 2025, qualifiedGain: tracked<number>(null, "manual-required"), capitalGains: tracked<number>(null, "manual-required"), complete: false },
      ],
    });
    expect(canCommit(assemble(incomplete, COMPLETE_MANUAL))).toBe(false);
    const acknowledgedOnly = assemble(incomplete, { ...COMPLETE_MANUAL, acknowledgedYears: [2025] });
    expect(canCommit(acknowledgedOnly)).toBe(false);
    const withoutQualified = assemble(incomplete, { ...COMPLETE_MANUAL, acknowledgedYears: [2025], capitalGainsByYear: { 2025: 120 } });
    expect(canCommit(withoutQualified)).toBe(false);
    const done = assemble(incomplete, {
      ...COMPLETE_MANUAL,
      acknowledgedYears: [2025],
      qualifiedGainByYear: { 2025: 300 },
      capitalGainsByYear: { 2025: 120 },
    });
    expect(done.realizedGains[0]).toMatchObject({ qualifiedGain: 300, capitalGains: 120, complete: false, acknowledged: true });
    expect(canCommit(done)).toBe(true);
  });

  it("blocks performanceBudgetConsumed only on the unpriced part of a lot's pre-horizon quantity", () => {
    const sold = rsu({ soldBeforeHorizon: 30 });
    const blocked = assemble(result({ rsuLots: [sold], esppLots: [] }), COMPLETE_MANUAL);
    expect(blocked.pending).toContainEqual({ subject: "G-100:2024-03-01", field: "performanceBudgetConsumed", blocking: true });
    const entered = assemble(result({ rsuLots: [sold], esppLots: [] }), {
      ...COMPLETE_MANUAL,
      budgetConsumedByLot: { "G-100:2024-03-01": 250 },
    });
    expect(entered.lots[0].lot).toMatchObject({ soldShares: 30, performanceBudgetConsumed: 250 });
    expect(canCommit(entered)).toBe(true);
  });

  it("derives performanceBudgetConsumed from the priced pre-horizon lines without a manual entry", () => {
    const sold = rsu({ soldBeforeHorizon: 30 });
    const mapped = result({ rsuLots: [sold], esppLots: [], preHorizonSales: [priced(30, `${RULES.cessionRegime.applicableFromYear}-02-01`, 1000)] });
    const assembled = assemble(mapped, COMPLETE_MANUAL);
    expect(assembled.pending.filter((gap) => gap.field === "performanceBudgetConsumed")).toEqual([]);
    expect(assembled.lots[0].lot.performanceBudgetConsumed).toBeGreaterThan(0);
    expect(canCommit(assembled)).toBe(true);
  });

  it("adds the manual entry to the derived part when a residual is unpriced (partial derivation)", () => {
    const sold = rsu({ soldBeforeHorizon: 40 });
    const mapped = result({ rsuLots: [sold], esppLots: [], preHorizonSales: [priced(30, "2024-04-01", 25)] });
    const blocked = assemble(mapped, COMPLETE_MANUAL);
    expect(blocked.pending).toContainEqual({ subject: "G-100:2024-03-01", field: "performanceBudgetConsumed", blocking: true });
    const entered = assemble(mapped, { ...COMPLETE_MANUAL, budgetConsumedByLot: { "G-100:2024-03-01": 7 } });
    const derivedOnly = assemble(result({ rsuLots: [rsu({ soldBeforeHorizon: 30 })], esppLots: [], preHorizonSales: [priced(30, "2024-04-01", 25)] }), COMPLETE_MANUAL);
    expect(entered.lots[0]?.lot.performanceBudgetConsumed).toBeCloseTo((derivedOnly.lots[0]?.lot.performanceBudgetConsumed ?? 0) + 7, 6);
    expect(canCommit(entered)).toBe(true);
  });

  it("blocks a complete year's capitalGains until entered, even when its qualifiedGain is derived", () => {
    const complete = result({
      realizedGains: [{ year: 2025, qualifiedGain: tracked(500, "derived"), capitalGains: tracked<number>(null, "manual-required"), complete: true }],
    });
    const blocked = assemble(complete, COMPLETE_MANUAL);
    expect(blocked.pending).toContainEqual({ subject: "year 2025", field: "capitalGains", blocking: true });
    expect(blocked.realizedGains[0]).toMatchObject({ qualifiedGain: 500, capitalGains: null, complete: true });
    expect(canCommit(blocked)).toBe(false);
    expect(canCommit(assemble(complete, { ...COMPLETE_MANUAL, capitalGainsByYear: { 2025: 0 } }))).toBe(true);
  });

  it("does not silently accept the discount proposal: an unaccepted proposal blocks, an accepted one commits", () => {
    const proposal = espp({ discountTaxedViaPayroll: tracked<boolean>(null, "manual-required", true) });
    const blocked = assemble(result({ rsuLots: [], esppLots: [proposal] }), {});
    expect(blocked.pending).toContainEqual({ subject: "ESPP:2025-06-30", field: "discountTaxedViaPayroll", blocking: true });
    expect(canCommit(blocked)).toBe(false);
    const accepted = assemble(result({ rsuLots: [], esppLots: [proposal] }), { discountTaxedByLot: { "ESPP:2025-06-30": true } });
    expect(accepted.lots[0].lot).toMatchObject({ discountTaxedViaPayroll: true });
    expect(canCommit(accepted)).toBe(true);
  });

  it("takes the canonical account price for an ESPP-only client (no RSU lot carries it)", () => {
    const assembled = assemble(result({ rsuLots: [], esppLots: [espp()] }), {});
    expect(assembled.lots[0].lot).toMatchObject({ kind: "ESPP", currentPricePerShare: 20 });
  });

  it("blocks a missing grant date until an ISO date is entered", () => {
    const missing = rsu({ grantDate: tracked<string>(null, "manual-required") });
    const blocked = assemble(result({ rsuLots: [missing], esppLots: [] }), COMPLETE_MANUAL);
    expect(blocked.pending).toContainEqual({ subject: "G-100:2024-03-01", field: "grantDate", blocking: true });
    const entered = assemble(result({ rsuLots: [missing], esppLots: [] }), { ...COMPLETE_MANUAL, grantDateByLot: { "G-100:2024-03-01": "2023-02-01" } });
    expect(entered.lots[0].lot).toMatchObject({ grantDate: "2023-02-01" });
    expect(canCommit(entered)).toBe(true);
  });

  it("never commits a lot that still has a blocking gap", () => {
    const assembled = assemble(result(), {});
    expect(committedLots(assembled).map((lot) => lot.id)).toEqual(["ESPP:2025-06-30"]);
    const complete = assemble(result(), COMPLETE_MANUAL);
    expect(committedLots(complete)).toHaveLength(2);
  });
});

describe("performanceBudgetConsumedOf (engine split reuse)", () => {
  const rules = RULES;
  const lot: RsuLot = {
    id: "G-100:2024-03-01",
    label: "G-100",
    holder: "client",
    currency: "USD",
    shares: 100,
    soldShares: 0,
    availableFromDate: "2024-03-02",
    kind: "RSU",
    status: "vested",
    isQualified: false,
    grantDate: "2023-03-01",
    vestDate: "2024-03-01",
    ageDate: null,
    purchasePricePerShare: null,
    plannedSaleYear: null,
    vestPricePerShare: 10,
    currentPricePerShare: 20,
  };
  const saleYear = rules.cessionRegime.applicableFromYear;

  it("consumes nothing when the sale is not above the vest price", () => {
    const flat = [{ lotId: lot.id, saleDate: `${saleYear}-02-01`, shares: 10, salePricePerShare: 10 }];
    expect(performanceBudgetConsumedOf(lot, flat, rules)).toBe(0);
  });

  it("caps the consumption at the performance budget when the gain is larger", () => {
    const large = [{ lotId: lot.id, saleDate: `${saleYear}-02-01`, shares: 100, salePricePerShare: 1000 }];
    const cap = rules.cessionRegime.performanceMultiple * lot.vestPricePerShare * lot.shares;
    expect(performanceBudgetConsumedOf(lot, large, rules)).toBeCloseTo(cap, 6);
  });
});

describe("nonSimulableLots (B6)", () => {
  it("lists every lot that is not in EUR and keeps EUR lots out", () => {
    const eur = { label: "EUR-lot", currency: "EUR" } as never;
    const usd = { label: "G-100", currency: "USD" } as never;
    expect(nonSimulableLots([eur, usd])).toEqual(["G-100"]);
  });
});
