import { describe, expect, it } from "vitest";
import { defaultClientContext, RULES } from "../data/defaults";
import { validateSimulationInput } from "../engine/validate";
import { assembleEtradeImport, canCommit, type AssembledImport } from "./assemble";
import { cleanDossierResult } from "./__fixtures__/cleanDossier";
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
    expect(summaryOf(payload)).toEqual({
      rsuLots: 1,
      esppLots: 0,
      sales: 0,
      realizedYears: 0,
      skippedYears: 1,
      skippedLotIds: [],
      hypothesisByField: {
        isQualified: { hypothese: 0, propose: 0 },
        vestPricePerShare: { hypothese: 0, propose: 0 },
        capitalGains: { hypothese: 0, propose: 0 },
        residualSalePrice: { hypothese: 0, propose: 0 },
        availableFromDate: { hypothese: 0, propose: 0 },
        grantDate: { hypothese: 0, propose: 0 },
        discountTaxedViaPayroll: { hypothese: 0, propose: 0 },
      },
      availableFromByLotKind: { RSU: 0, ESPP: 0 },
      hypothesisCount: 0,
      fiscalCount: 0,
      droppedLines: 0,
    });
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
    expect(payload.realizedGains).toEqual([{ year: 2023, qualifiedGain: 300, capitalGains: 40, hypotheses: [] }]);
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
    expect(payload.realizedGains).toEqual([{ year: 2023, qualifiedGain: 300, capitalGains: 0, hypotheses: [assembled.hypotheses[0]] }]);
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

describe("commitPayload and summaryOf on the clean dossier (A5)", () => {
  async function clean(): Promise<{ assembled: AssembledImport; payload: ReturnType<typeof commitPayload>; mapped: EtradeImportResult }> {
    const mapped = await cleanDossierResult();
    const assembled = assembleEtradeImport(mapped, {}, RULES);
    return { assembled, payload: commitPayload(assembled, {}), mapped };
  }

  it("commits every non-blocked lot, each with its own hypotheses", async () => {
    const { assembled, payload } = await clean();
    expect(canCommit(assembled)).toBe(true);
    expect(payload.lots.map((lot) => lot.id)).toEqual(assembled.lots.map((entry) => entry.lot.id));
    for (const lot of payload.lots) {
      const source = assembled.lots.find((entry) => entry.lot.id === lot.id);
      expect(lot.hypotheses).toEqual(source?.hypotheses);
    }
  });

  it("puts every grant entry on every lot of its grant (N1), with both kinds", async () => {
    const { assembled, payload } = await clean();
    const grantEntries = assembled.hypotheses.filter((entry) => entry.field === "isQualified");
    expect(grantEntries.length).toBeGreaterThan(0);
    for (const entry of grantEntries) {
      const ofGrant = payload.lots.filter((lot) => lot.kind === "RSU" && lot.id.startsWith(`${entry.subject}:`));
      expect(ofGrant.length).toBeGreaterThan(1);
      for (const lot of ofGrant) expect(lot.hypotheses).toContainEqual(entry);
    }
    expect(new Set(payload.lots.flatMap((lot) => lot.hypotheses?.map((entry) => entry.kind) ?? []))).toEqual(new Set(["hypothese", "propose"]));
  });

  it("puts the year entries on the realized gains of the year", async () => {
    const { assembled, payload } = await clean();
    const yearEntries = assembled.hypotheses.filter((entry) => entry.field === "capitalGains");
    expect(payload.realizedGains.length).toBeGreaterThan(0);
    for (const year of payload.realizedGains) {
      expect(year.hypotheses).toEqual(yearEntries.filter((entry) => entry.subject === String(year.year)));
    }
  });

  it("counts one line per field and kind, the fiscal ones and the dropped lines, from the assembled list", async () => {
    const { assembled, payload, mapped } = await clean();
    const summary = summaryOf(payload, [], mapped.rejected.length + mapped.conflicts.length);
    expect(summary.availableFromByLotKind).toEqual({ RSU: 2, ESPP: 1 });
    const countOf = (field: string, kind: string) => assembled.hypotheses.filter((entry) => entry.field === field && entry.kind === kind).length;
    expect(summary.hypothesisByField).toEqual({
      isQualified: { hypothese: countOf("isQualified", "hypothese"), propose: countOf("isQualified", "propose") },
      vestPricePerShare: { hypothese: countOf("vestPricePerShare", "hypothese"), propose: countOf("vestPricePerShare", "propose") },
      capitalGains: { hypothese: countOf("capitalGains", "hypothese"), propose: countOf("capitalGains", "propose") },
      residualSalePrice: { hypothese: countOf("residualSalePrice", "hypothese"), propose: countOf("residualSalePrice", "propose") },
      availableFromDate: { hypothese: countOf("availableFromDate", "hypothese"), propose: countOf("availableFromDate", "propose") },
      grantDate: { hypothese: countOf("grantDate", "hypothese"), propose: countOf("grantDate", "propose") },
      discountTaxedViaPayroll: { hypothese: countOf("discountTaxedViaPayroll", "hypothese"), propose: countOf("discountTaxedViaPayroll", "propose") },
    });
    expect(summary.hypothesisByField.vestPricePerShare).toEqual({ hypothese: 0, propose: 1 });
    expect(summary.hypothesisByField.availableFromDate).toEqual({ hypothese: 3, propose: 0 });
    expect(summary.hypothesisCount).toBe(assembled.hypotheses.length);
    const perKind = Object.values(summary.hypothesisByField).flatMap((kinds) => Object.values(kinds));
    expect(summary.hypothesisCount).toBe(perKind.reduce((total, count) => total + count, 0));
    expect(summary.fiscalCount).toBe(assembled.hypotheses.filter((entry) => entry.fiscal).length);
    expect(summary.droppedLines).toBe(mapped.rejected.length + mapped.conflicts.length);
    expect(summaryOf(payload, [], 3).droppedLines).toBe(3);
    expect(summary.skippedLotIds).toEqual([]);
  });

  it("reports the skipped lots by their ids, next to the counts", async () => {
    const { payload } = await clean();
    const summary = summaryOf(payload, ["G-2001:2026-05-15"]);
    expect(summary.skippedLotIds.length).toBe(1);
    expect(summary.rsuLots).toBe(payload.lots.filter((lot) => lot.kind === "RSU").length);
  });
});
