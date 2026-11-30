import { describe, expect, it } from "vitest";
import { defaultClientContext, RULES } from "../data/defaults";
import { validateSimulationInput } from "../engine/validate";
import { assembleEtradeImport } from "./assemble";
import { applyOptional, commitPayload, mergeRealizedGains, summaryOf } from "./completion";
import type { EtradeImportResult, ParsedRsuLot, Tracked } from "./etrade";

// Every value below is fabricated.
function tracked<T>(value: T | null, status: Tracked<T>["status"]): Tracked<T> {
  return { value, proposal: null, status, source: "fabricated" };
}

function baseResult(overrides: Partial<EtradeImportResult> = {}): EtradeImportResult {
  const lot: ParsedRsuLot = {
    grantNumber: "G-7", vestDate: "2023-05-15", shares: 50, soldBeforeHorizon: 0, sellableFromDate: tracked("2023-05-16", "imported"),
    vestPricePerShare: tracked(20, "imported"), grantDate: tracked("2021-01-01", "imported"), currentPricePerShare: tracked(25, "derived"),
    isQualified: tracked<boolean>(null, "manual-required"), status: "vested",
  };
  return { horizonStartYear: 2024, accountPricePerShare: tracked(25, "derived"), rsuLots: [lot], esppLots: [], sales: [], preHorizonSales: [], residuals: [], realizedGains: [], rejected: [], checks: [], conflicts: [], dropped: [], ...overrides };
}

describe("commitPayload", () => {
  it("lands the committed lots with the optional fields applied, and skips an incomplete year left unfilled", () => {
    const assembled = assembleEtradeImport(
      baseResult({
        realizedGains: [{ year: 2022, qualifiedGain: tracked<number>(null, "manual-required"), capitalGains: tracked<number>(null, "manual-required"), complete: false }],
      }),
      { isQualified: { "G-7": true }, acknowledgedYears: [2022], capitalGainsByYear: { 2022: 90 } },
      RULES,
    );
    const payload = commitPayload(assembled, { "G-7:2023-05-15": { holder: " Spouse ", plannedSaleYear: 2027.9 } });
    expect(payload.lots).toHaveLength(1);
    expect(payload.lots[0]).toMatchObject({ holder: "Spouse" });
    expect(payload.realizedGains).toEqual([]);
    expect(payload.skippedYears).toEqual([2022]);
    expect(summaryOf(payload)).toEqual({ rsuLots: 1, esppLots: 0, sales: 0, realizedYears: 0, skippedYears: 1, skippedLotIds: [] });
  });

  it("keeps the optional fields of an RSU lot and the empty holder default", () => {
    const assembled = assembleEtradeImport(baseResult(), { isQualified: { "G-7": true } }, RULES);
    const [lot] = commitPayload(assembled, {}).lots;
    expect(applyOptional(lot, { plannedSaleYear: 2027 })).toMatchObject({ plannedSaleYear: 2027, holder: "client" });
    expect(applyOptional(lot, { holder: "   " })).toMatchObject({ holder: "client" });
  });
});

describe("commitPayload: every past-sale year lands", () => {
  it("lands a complete year with its derived qualifiedGain and its manual capitalGains, and the simulation input validates", () => {
    const assembled = assembleEtradeImport(
      baseResult({
        realizedGains: [{ year: 2023, qualifiedGain: tracked(300, "derived"), capitalGains: tracked<number>(null, "manual-required"), complete: true }],
      }),
      { isQualified: { "G-7": true }, capitalGainsByYear: { 2023: 40 } },
      RULES,
    );
    const payload = commitPayload(assembled, {});
    expect(payload.realizedGains).toEqual([{ year: 2023, qualifiedGain: 300, capitalGains: 40 }]);
    expect(payload.skippedYears).toEqual([]);
    expect(summaryOf(payload)).toMatchObject({ realizedYears: 1, skippedYears: 0 });
    const context = { ...defaultClientContext(), realizedGains: payload.realizedGains, esppExcludedFromGrossIncome: payload.esppExcludedFromGrossIncome };
    expect(() => validateSimulationInput({ lots: payload.lots, sales: payload.sales, context, horizonStartYear: 2024 }, RULES)).not.toThrow();
  });

  it("lands a complete year with the default capital gains and the entry that says so", () => {
    const assembled = assembleEtradeImport(
      baseResult({
        realizedGains: [{ year: 2023, qualifiedGain: tracked(300, "derived"), capitalGains: tracked<number>(null, "manual-required"), complete: true }],
      }),
      { isQualified: { "G-7": true } },
      RULES,
    );
    const payload = commitPayload(assembled, {});
    expect(payload.skippedYears).toEqual([]);
    expect(payload.realizedGains).toEqual([{ year: 2023, qualifiedGain: 300, capitalGains: 0 }]);
    expect(assembled.hypotheses).toContainEqual({
      subject: "2023",
      field: "capitalGains",
      kind: "hypothese",
      fiscal: false,
      notice: "Plus-values en capital non calculées par l'import : 0 proposé, sans effet sur la simulation actuelle. Modifiable.",
    });
  });
});

describe("summaryOf skipped ids", () => {
  it("reports the skipped lot ids and keeps the count-only fields", () => {
    const payload = commitPayload(assembleEtradeImport(baseResult(), { isQualified: { "G-7": true } }, RULES), {});
    expect(summaryOf(payload, ["G-7:2023-05-15"])).toMatchObject({ rsuLots: 1, skippedLotIds: ["G-7:2023-05-15"] });
    expect(summaryOf(payload).skippedLotIds).toEqual([]);
  });
});

describe("mergeRealizedGains", () => {
  it("replaces the years of the import and keeps the others, sorted", () => {
    const merged = mergeRealizedGains(
      [{ year: 2023, qualifiedGain: 1, capitalGains: 0 }, { year: 2021, qualifiedGain: 2, capitalGains: 0 }],
      [{ year: 2023, qualifiedGain: 9, capitalGains: 3 }],
    );
    expect(merged.map((entry) => [entry.year, entry.qualifiedGain])).toEqual([[2021, 2], [2023, 9]]);
  });
});
