import { describe, expect, it } from "vitest";
import { headerSignature, mapEtradeWorkbooks, proposedDuplicateColumns, type EtradeInput, type EtradeImportResult } from "./etrade";
import { readXlsx, type XlsxWorkbook } from "./xlsx";
import {
  benefitEsppSheet,
  benefitRestrictedSheet,
  benefitTypeSheet,
  buildXlsx,
  BH_RESTRICTED_HEADERS,
  GL_EXPANDED_HEADERS,
  glExpandedSheet,
  layoutSheet,
  type LayoutValue,
  holdingBlockedSheet,
  HOLDING_BLOCKED_HEADERS,
  holdingUnvestedSheet,
  TIME_STYLES,
  type LayoutRow,
  type XlsxSheetSpec,
} from "./__fixtures__/xlsxWriter";

// Every value below is fabricated: no row of a real export is reproduced.
// The scenario: one grant G-1001 with three tranches (100, 100, 80), two RSU sales of 2022 that
// match one event group (50 + 30 = 80), and a holding of 80 unvested shares at an account price of 40.

type FamilyKey = "gl" | "benefit" | "holdingStatus" | "holdingBenefitType" | "byStatus";
type Families = Partial<Record<FamilyKey, XlsxSheetSpec[] | undefined>>;

const GL_SALE = {
  "Record Type": "Sell",
  "Plan Type": "RS",
  "Grant Number": "G-1001",
  "Vest Date": "05/15/2022",
  Quantity: 50,
  "Date Sold": "11/02/2022",
  "Proceeds Per Share": "$35.00",
  "Ordinary Income Recognized": 250,
  "Vest Date FMV": 30,
  "Purchase Date": "--",
  "Purchase Price": 0,
  "Adjusted Cost Basis Per Share": "--",
  "Purchase Date Fair Mkt. Value": "--",
};
const GL_SALE_SPLIT: LayoutRow = { ...GL_SALE, Quantity: 30, "Ordinary Income Recognized": 150 };
const GL_ROWS: LayoutRow[] = [GL_SALE, GL_SALE_SPLIT];

const RS_GRANT: LayoutRow = { "Record Type": "Grant", "Grant Number": "G-1001", "Grant Date": "15-MAR-2021", "Granted Qty.": 280 };
const RS_TRANCHES: LayoutRow[] = [
  { "Record Type": "Vest Schedule", "Grant Number": "G-1001", "Vest Date": "05/15/2022", "Granted Qty.": 100 },
  { "Record Type": "Vest Schedule", "Grant Number": "G-1001", "Vest Date": "05/15/2023", "Granted Qty.": 100 },
  { "Record Type": "Vest Schedule", "Grant Number": "G-1001", "Vest Date": "05/15/2024", "Granted Qty.": 80 },
];
const RS_EVENT_2022: LayoutRow = { "Record Type": "Event", "Grant Number": "G-1001", "Event Type": "Shares sold", Date: "11/02/2022", "Qty. or Amount": 80 };
const RS_ROWS: LayoutRow[] = [RS_GRANT, ...RS_TRANCHES, RS_EVENT_2022];

const BLOCKED_TOTAL: LayoutRow = { "Record Type": "Overall Total", "Est. Market Value": 3200 };
const BLOCKED_ROWS: LayoutRow[] = [
  { "Record Type": "unexercisedgrant", "Grant Number": "G-1001", "Vest Date": "15-MAY-2022", "Release Date": "15-MAY-2022", "Blocked Qty.": 0, "Est. Market Value": 0 },
  { "Record Type": "unexercisedgrant", "Grant Number": "G-1001", "Vest Date": "15-MAY-2023", "Release Date": "15-MAY-2023", "Blocked Qty.": 0, "Est. Market Value": 0 },
  {
    "Record Type": "unexercisedgrant", "Grant Number": "G-1001", "Vest Date": "15-MAY-2024", "Release Date": "--",
    "First Sellable Date": "15-MAY-2025", "Transferable Date": "--", "Blocked Qty.": 80, "Est. Market Value": 3200,
  },
  BLOCKED_TOTAL,
];
const UNVESTED_ROWS: LayoutRow[] = [
  { "Record Type": "Grant", "Grant Number": "G-1001", "Grant Date": "15-MAR-2021", "Est. Market Value": 3200, "Unvested Qty.": 80 },
  { "Record Type": "Vest Schedule", "Grant Number": "G-1001", "Vest Date": "05/15/2022", "Granted Qty.": 100, "Unvested Qty.": 0, "Market Value at Release": 30 },
  { "Record Type": "Vest Schedule", "Grant Number": "G-1001", "Vest Date": "05/15/2023", "Granted Qty.": 100, "Unvested Qty.": 0, "Market Value at Release": 35 },
  { "Record Type": "Vest Schedule", "Grant Number": "G-1001", "Vest Date": "05/15/2024", "Granted Qty.": 80, "Unvested Qty.": 80, "Market Value at Release": "--" },
  { "Record Type": "Overall Total", "Est. Market Value": 3200 },
];
const BENEFIT_TYPE_ROWS: LayoutRow[] = [
  { "Record Type": "Grant", "Grant Number": "G-1001", "Granted Qty.": 280, "Sellable Qty.": 180, "Est. Market Value": 9999, Type: "Restricted Stock" },
];

function defaultFamilies(): Families {
  return {
    gl: [glExpandedSheet(GL_ROWS)],
    benefit: [benefitEsppSheet([]), benefitRestrictedSheet(RS_ROWS)],
    holdingStatus: [holdingBlockedSheet(BLOCKED_ROWS), holdingUnvestedSheet(UNVESTED_ROWS)],
    holdingBenefitType: [benefitTypeSheet(BENEFIT_TYPE_ROWS)],
  };
}

async function book(sheets: XlsxSheetSpec[]): Promise<XlsxWorkbook> {
  return readXlsx(await buildXlsx({ sheets, ...TIME_STYLES }));
}

// The snapshot identity of the default holding view: one grant with 80 unvested shares (§5.4).
const DEFAULT_SNAPSHOT = "G-1001|80";

async function inputWith(families: Families, horizonDate = "2024-01-01", extra: Partial<EtradeInput> = {}): Promise<EtradeInput> {
  const merged = { ...defaultFamilies(), ...families };
  const workbook = async (key: FamilyKey): Promise<XlsxWorkbook | undefined> => {
    const sheets = merged[key];
    return sheets === undefined ? undefined : book(sheets);
  };
  return {
    gl: await workbook("gl"),
    benefit: await workbook("benefit"),
    holdingStatus: await workbook("holdingStatus"),
    holdingBenefitType: await workbook("holdingBenefitType"),
    byStatus: await workbook("byStatus"),
    dropped: [],
    snapshot: DEFAULT_SNAPSHOT,
    horizonDate,
    columnOverrides: {},
    ...extra,
  };
}

async function mapWith(families: Families, horizonDate?: string, extra?: Partial<EtradeInput>): Promise<EtradeImportResult> {
  return mapEtradeWorkbooks(await inputWith(families, horizonDate, extra));
}

const ESPP_PURCHASE: LayoutRow = {
  "Record Type": "Purchase", "Purchase Date": "15-SEP-2023", "Purchase Price": 150, "Purchased Qty.": 50,
  "Purchase Date FMV": "$187.25", "Tax Collection Shares": 12, "Grant Date FMV": "$160.00", "Contribution Source": "Employee Contribution",
};
const ESPP_SALE: LayoutRow = {
  "Record Type": "Sell", "Plan Type": "ESPP", "Purchase Date": "09/15/2023", "Purchase Price": 150,
  "Adjusted Cost Basis Per Share": 187.250013, "Purchase Date Fair Mkt. Value": 187.25, "Grant Date FMV": 160,
  Quantity: 38, "Date Sold": "12/01/2023", "Proceeds Per Share": 200, "Vest Date": "--", "Vest Date FMV": 999, "Grant Number": "--",
};
const ESPP_STC: LayoutRow = {
  "Record Type": "ESPP STC", "Plan Type": "ESPP", "Purchase Date": "09/15/2023", Quantity: 12, "Date Sold": "09/15/2023", "Proceeds Per Share": "--",
};
const ESPP_EVENT: LayoutRow = { "Record Type": "Event", "Event Type": "Shares sold", Date: "12/04/2023", "Qty. or Amount": 5 };

function esppFamilies(): Families {
  return {
    gl: [glExpandedSheet([...GL_ROWS, ESPP_SALE, ESPP_STC])],
    benefit: [benefitEsppSheet([ESPP_PURCHASE, ESPP_EVENT]), benefitRestrictedSheet(RS_ROWS)],
  };
}

function tranche(result: EtradeImportResult, vestDate: string) {
  const lot = result.rsuLots.find((item) => item.vestDate === vestDate);
  if (lot === undefined) throw new Error(`no RSU lot for ${vestDate}`);
  return lot;
}

describe("mapEtradeWorkbooks: default scenario", () => {
  it("builds the RSU lots with imported vest prices, sellable dates and the account price", async () => {
    const result = await mapWith({});
    expect(result.horizonStartYear).toBe(2024);
    expect(result.rsuLots.map((lot) => [lot.vestDate, lot.shares, lot.soldBeforeHorizon, lot.status])).toEqual([
      ["2022-05-15", 100, 80, "vested"],
      ["2023-05-15", 100, 0, "vested"],
      ["2024-05-15", 80, 0, "unvested"],
    ]);
    expect(tranche(result, "2022-05-15").vestPricePerShare).toMatchObject({ value: 30, status: "imported" });
    expect(tranche(result, "2023-05-15").sellableFromDate).toMatchObject({ value: null, status: "manual-required" });
    expect(tranche(result, "2024-05-15").sellableFromDate).toMatchObject({ value: "2025-05-15", source: "Blocked!First Sellable Date" });
    expect(tranche(result, "2024-05-15").vestPricePerShare).toMatchObject({ value: null, proposal: 40, status: "manual-required" });
    expect(tranche(result, "2022-05-15").currentPricePerShare).toMatchObject({ value: 40, status: "derived" });
    expect(result.accountPricePerShare).toMatchObject({ value: 40, status: "derived" });
    expect(tranche(result, "2022-05-15").isQualified).toMatchObject({ value: null, status: "manual-required" });
    expect(tranche(result, "2022-05-15").grantDate).toMatchObject({ value: "2021-03-15", status: "imported" });
  });

  it("splits a sale group across lines and matches it by sums (no residual)", async () => {
    const result = await mapWith({});
    expect(result.checks).toContainEqual({ name: "RSU sales G-1001 2022-11-02", expected: 80, actual: 80, ok: true });
    expect(result.residuals).toEqual([]);
    expect(result.rejected).toEqual([]);
    expect(result.conflicts).toEqual([]);
  });

  it("reports the realized gain of the pre-horizon year as qualified, complete, never a silent zero", async () => {
    const result = await mapWith({});
    expect(result.realizedGains).toHaveLength(1);
    expect(result.realizedGains[0]).toMatchObject({ year: 2022, complete: true });
    expect(result.realizedGains[0].qualifiedGain).toMatchObject({ value: 400, status: "derived" });
    expect(result.realizedGains[0].capitalGains).toMatchObject({ value: null, status: "manual-required" });
  });

  it("checks the grant tranches against the grant total and the benefit-type quantity", async () => {
    const result = await mapWith({});
    expect(result.checks).toContainEqual({ name: "grant G-1001 tranches", expected: 280, actual: 280, ok: true });
    expect(result.checks).toContainEqual({ name: "grant G-1001 benefit-type cross-check", expected: 280, actual: 280, ok: true });
    expect(result.checks).toContainEqual({ name: "blocked overall total", expected: 3200, actual: 3200, ok: true });
  });

  it("is deterministic over its arguments", async () => {
    expect(await mapWith({})).toEqual(await mapWith({}));
  });

  it("gives the same result with inline strings as with shared strings", async () => {
    const inline = await mapWith({ gl: [glExpandedSheet(GL_ROWS, { inline: true })] });
    expect(inline).toEqual(await mapWith({}));
  });
});

describe("mapEtradeWorkbooks: horizon boundary (W7)", () => {
  it("sends a sale dated before the horizon in the horizon year to soldShares, with its year", async () => {
    const result = await mapWith({}, "2022-12-31");
    expect(result.horizonStartYear).toBe(2022);
    expect(tranche(result, "2022-05-15").soldBeforeHorizon).toBe(80);
    expect(result.sales).toEqual([]);
    expect(result.realizedGains.map((gain) => gain.year)).toEqual([2022]);
  });

  it("keeps a sale on or after the horizon in sales[] and out of soldShares", async () => {
    const result = await mapWith({}, "2022-06-01");
    expect(tranche(result, "2022-05-15").soldBeforeHorizon).toBe(0);
    expect(result.sales.map((sale) => [sale.lotKey, sale.saleDate, sale.shares])).toEqual([
      ["G-1001:2022-05-15", "2022-11-02", 50],
      ["G-1001:2022-05-15", "2022-11-02", 30],
    ]);
    expect(result.sales[0].salePricePerShare).toMatchObject({ value: 35, status: "imported" });
    expect(result.realizedGains).toEqual([]);
  });
});

describe("mapEtradeWorkbooks: header rows and views (§7.3)", () => {
  it("finds the header row below metadata rows", async () => {
    const preamble = [["Export title", "--"], ["Generated", "--"]];
    const result = await mapWith({ gl: [glExpandedSheet(GL_ROWS, { preamble })] });
    expect(result.rejected).toEqual([]);
    expect(result.rsuLots).toHaveLength(3);
    expect(result.checks).toContainEqual({ name: "RSU sales G-1001 2022-11-02", expected: 80, actual: 80, ok: true });
  });

  it("rejects the view naming a renamed required header, with no alias", async () => {
    const sheet = glExpandedSheet(GL_ROWS);
    sheet.rows[0].cells = sheet.rows[0].cells.map((cell) => (cell.value === "Quantity" ? { ...cell, value: "Qty" } : cell));
    const result = await mapWith({ gl: [sheet] });
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "gl", reason: expect.stringContaining("quantity") }));
    expect(result.sales).toEqual([]);
  });

  it("rejects the view naming a sheet that is missing from its family", async () => {
    const result = await mapWith({ holdingStatus: [holdingBlockedSheet(BLOCKED_ROWS)] });
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "holding", sheet: "Unvested" }));
    expect(result.rsuLots.map((lot) => lot.vestDate)).toEqual(["2022-05-15", "2023-05-15", "2024-05-15"]);
  });

  it("rejects the Blocked row whose Release Date cell is unparseable, and keeps the other rows", async () => {
    const bad: LayoutRow[] = [{ ...BLOCKED_ROWS[0], "Release Date": "soon" }, ...BLOCKED_ROWS.slice(1)];
    const result = await mapWith({ holdingStatus: [holdingBlockedSheet(bad), holdingUnvestedSheet(UNVESTED_ROWS)] });
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "holding", sheet: "Blocked", rowNumber: 2 }));
    expect(tranche(result, "2022-05-15").sellableFromDate).toMatchObject({ value: null, status: "manual-required" });
  });

  it("rejects the Blocked view naming a missing Release Date column", async () => {
    const sheet = holdingBlockedSheet(BLOCKED_ROWS);
    sheet.rows[0].cells = sheet.rows[0].cells.map((cell) => (cell.value === "Release Date" ? { ...cell, value: "Release" } : cell));
    const result = await mapWith({ holdingStatus: [sheet, holdingUnvestedSheet(UNVESTED_ROWS)] });
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "holding", sheet: "Blocked", reason: expect.stringContaining("release date") }));
    expect(tranche(result, "2024-05-15").sellableFromDate).toMatchObject({ value: null, status: "manual-required" });
  });

  it("rejects the benefit view when the file is not provided, the other views continue", async () => {
    const result = await mapWith({ benefit: undefined });
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "benefit", reason: "BenefitHistory file not provided" }));
    expect(result.rsuLots).toEqual([]);
    expect(result.checks.length).toBeGreaterThan(0);
  });

  it("ignores the collapsed G&L file as a sales source (B6)", async () => {
    const collapsed = await book([glExpandedSheet([{ ...GL_SALE, Quantity: 999, "Ordinary Income Recognized": 0 }])]);
    const result = await mapWith({}, "2022-06-01", { glCollapsed: collapsed });
    expect(result.sales.map((sale) => sale.shares)).toEqual([50, 30]);
    expect(result.realizedGains).toEqual([]);
  });

  it("collects a duplicate header populated twice on one row as a conflict (M3)", async () => {
    const blocked: LayoutRow[] = [
      ["unexercisedgrant", "G-1001", "15-MAY-2024", "--", "15-MAY-2025", "--", 80, 3200, "15-MAY-2024", null],
    ];
    const result = await mapWith({ holdingStatus: [holdingBlockedSheet(blocked), holdingUnvestedSheet(UNVESTED_ROWS)] });
    expect(result.conflicts).toContainEqual(expect.objectContaining({ subject: "Blocked!vest date" }));
  });

  it("rejects a sale row with an impossible date and keeps the other rows", async () => {
    const bad: LayoutRow = { ...GL_SALE_SPLIT, "Date Sold": "2022-02-30" };
    const result = await mapWith({ gl: [glExpandedSheet([GL_SALE, bad])] });
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "gl", rowNumber: 3 }));
    expect(result.sales).toEqual([]);
  });

  it("refuses an invalid horizon date", async () => {
    await expect(mapWith({}, "2024-02-30")).rejects.toThrow("horizonDate");
  });
});

describe("mapEtradeWorkbooks: priced pre-horizon sale lines (§5.8, slice-3)", () => {
  it("exposes the priced pre-horizon lines of a lot in sale order and keeps the unpriced residual out", async () => {
    const event: LayoutRow = { "Record Type": "Event", "Grant Number": "G-1001", "Event Type": "Shares sold", Date: "03/10/2023", "Qty. or Amount": 100 };
    const result = await mapWith({ benefit: [benefitEsppSheet([]), benefitRestrictedSheet([...RS_ROWS, event])] });
    expect(result.preHorizonSales.map((sale) => [sale.lotKey, sale.saleDate, sale.shares])).toEqual([
      ["G-1001:2022-05-15", "2022-11-02", 50],
      ["G-1001:2022-05-15", "2022-11-02", 30],
    ]);
    expect(result.preHorizonSales[0].salePricePerShare).toMatchObject({ value: 35, status: "imported" });
    expect(result.residuals).toContainEqual({ kind: "derived-residual", grantNumber: "G-1001", saleDate: "2023-03-10", quantity: 100 });
    expect(tranche(result, "2022-05-15").soldBeforeHorizon).toBe(80);
    expect(tranche(result, "2023-05-15").soldBeforeHorizon).toBe(100);
  });
});

describe("mapEtradeWorkbooks: residuals (§5.7)", () => {
  it("assigns a unique tranche residual before the horizon as derived-residual, never priced", async () => {
    const event: LayoutRow = { "Record Type": "Event", "Grant Number": "G-1001", "Event Type": "Shares sold", Date: "03/10/2023", "Qty. or Amount": 100 };
    const result = await mapWith({ benefit: [benefitEsppSheet([]), benefitRestrictedSheet([...RS_ROWS, event])] });
    expect(result.residuals).toEqual([{ kind: "derived-residual", grantNumber: "G-1001", saleDate: "2023-03-10", quantity: 100 }]);
    expect(tranche(result, "2023-05-15").soldBeforeHorizon).toBe(100);
    expect(result.sales).toEqual([]);
    expect(result.realizedGains.find((gain) => gain.year === 2023)).toMatchObject({ complete: false, qualifiedGain: { value: null, status: "manual-required" } });
  });

  it("keeps a unique post-horizon residual as a sale with a manual price (blocking)", async () => {
    const event: LayoutRow = { "Record Type": "Event", "Grant Number": "G-1001", "Event Type": "Shares sold", Date: "06/03/2024", "Qty. or Amount": 80 };
    const result = await mapWith({ benefit: [benefitEsppSheet([]), benefitRestrictedSheet([...RS_ROWS, event])] }, "2024-01-01");
    expect(result.residuals).toContainEqual({ kind: "manual-price", grantNumber: "G-1001", saleDate: "2024-06-03", quantity: 80 });
    expect(result.sales).toContainEqual(expect.objectContaining({ lotKey: "G-1001:2024-05-15", saleDate: "2024-06-03", shares: 80 }));
    expect(result.sales[0].salePricePerShare).toMatchObject({ value: null, status: "manual-required" });
  });

  it("reports a residual that matches no single tranche as unreconciled", async () => {
    const event: LayoutRow = { "Record Type": "Event", "Grant Number": "G-1001", "Event Type": "Shares sold", Date: "06/03/2024", "Qty. or Amount": 15 };
    const result = await mapWith({ benefit: [benefitEsppSheet([]), benefitRestrictedSheet([...RS_ROWS, event])] });
    expect(result.residuals).toContainEqual({ kind: "unreconciled", grantNumber: "G-1001", saleDate: "2024-06-03", quantity: 15 });
    expect(result.sales).toEqual([]);
  });

  it("reports a quantity gap within one sale group as unreconciled with the gap quantity", async () => {
    const event: LayoutRow = { "Record Type": "Event", "Grant Number": "G-1001", "Event Type": "Shares sold", Date: "11/02/2022", "Qty. or Amount": 90 };
    const result = await mapWith({ benefit: [benefitEsppSheet([]), benefitRestrictedSheet([RS_GRANT, ...RS_TRANCHES, event])] });
    expect(result.residuals).toContainEqual({ kind: "unreconciled", grantNumber: "G-1001", saleDate: "2022-11-02", quantity: 10 });
    expect(result.checks).toContainEqual({ name: "RSU sales G-1001 2022-11-02", expected: 90, actual: 80, ok: false });
  });
});

describe("mapEtradeWorkbooks: ESPP (§4, §5.6, W2, W3, W4, M5)", () => {
  it("matches the purchase, takes the precise G&L values and the payroll flag", async () => {
    const result = await mapWith(esppFamilies());
    expect(result.esppLots).toHaveLength(1);
    const lot = result.esppLots[0];
    expect(lot).toMatchObject({ purchaseDate: "2023-09-15", shares: 50, soldBeforeHorizon: 38 });
    expect(lot.purchasePricePerShare).toMatchObject({ value: 150, status: "imported", source: "G&L_Expanded!Purchase Price" });
    expect(lot.marketValueAtPurchasePerShare.value).toBeCloseTo(187.250013, 9);
    expect(lot.offeringStartFmv).toMatchObject({ value: 160, status: "imported" });
    expect(lot.discountTaxedViaPayroll).toMatchObject({ value: true, status: "derived" });
    expect(lot.sellableFromDate).toMatchObject({ value: null, status: "manual-required" });
  });

  it("checks the two G&L FMV columns and the BenefitHistory FMV, and counts sell-to-cover once", async () => {
    const result = await mapWith(esppFamilies());
    expect(result.checks).toContainEqual({ name: "espp 2023-09-15 G&L FMV columns", expected: 187.250013, actual: 187.25, ok: true });
    expect(result.checks).toContainEqual({ name: "espp 2023-09-15 BenefitHistory FMV", expected: 187.250013, actual: 187.25, ok: true });
    expect(result.checks).toContainEqual({ name: "ESPP sell-to-cover", expected: 12, actual: 12, ok: true });
    expect(result.sales.filter((sale) => sale.lotKey.startsWith("ESPP"))).toEqual([]);
  });

  it("ignores Vest Date FMV on an ESPP row (cross-kind, W3)", async () => {
    const result = await mapWith(esppFamilies());
    expect(tranche(result, "2022-05-15").vestPricePerShare.value).toBe(30);
    expect(result.esppLots[0].marketValueAtPurchasePerShare.value).not.toBe(999);
  });

  it("reports an ESPP event with no G&L line as unreconciled, never in a lot (W4)", async () => {
    const result = await mapWith(esppFamilies());
    expect(result.residuals).toContainEqual({ kind: "unreconciled", grantNumber: "", saleDate: "2023-12-04", quantity: 5 });
    expect(result.esppLots[0].soldBeforeHorizon).toBe(38);
    expect(result.checks).toContainEqual({ name: "ESPP sales 2023-12-04", expected: 5, actual: 0, ok: false });
  });

  it("gives the ESPP sale a realized gain computed on the market value at purchase", async () => {
    const result = await mapWith(esppFamilies());
    const year = result.realizedGains.find((gain) => gain.year === 2023);
    expect(year?.complete).toBe(true);
    expect(year?.qualifiedGain.value).toBeCloseTo((200 - 187.250013) * 38, 6);
  });
});

describe("mapEtradeWorkbooks: rounding and integer chain (§5.5, R2-B3)", () => {
  it("rounds a fractional tranche to the nearest integer and reports the change", async () => {
    const tranches = [RS_GRANT, RS_TRANCHES[0], { ...RS_TRANCHES[1], "Granted Qty.": 100.4 }, RS_TRANCHES[2], RS_EVENT_2022];
    const grant = { ...RS_GRANT, "Granted Qty.": 280.4 };
    const result = await mapWith({ benefit: [benefitEsppSheet([]), benefitRestrictedSheet([grant, ...tranches.slice(1)])] });
    expect(tranche(result, "2023-05-15").shares).toBe(100);
    expect(result.conflicts).toContainEqual({ subject: "G-1001:2023-05-15", detail: "rounded: shares 100.4 -> 100, soldShares 0 -> 0" });
  });

  it("rejects a lot whose shares round below 1 and reports it", async () => {
    const tiny = { ...RS_TRANCHES[1], "Granted Qty.": 0.4 };
    const grant = { ...RS_GRANT, "Granted Qty.": 180.4 };
    const result = await mapWith({ benefit: [benefitEsppSheet([]), benefitRestrictedSheet([grant, RS_TRANCHES[0], tiny, RS_TRANCHES[2], RS_EVENT_2022])] });
    expect(result.rsuLots.map((lot) => lot.vestDate)).toEqual(["2022-05-15", "2024-05-15"]);
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "lot", reason: expect.stringContaining("round below 1") }));
  });
});

describe("mapEtradeWorkbooks: snapshot and price (§5.3, §5.4, R2-B1)", () => {
  it("warns when price-capable rows of one snapshot disagree by more than a centime", async () => {
    const unvested: LayoutRow[] = [{ ...UNVESTED_ROWS[0], "Est. Market Value": 3300 }, ...UNVESTED_ROWS.slice(1)];
    const result = await mapWith({ holdingStatus: [holdingBlockedSheet(BLOCKED_ROWS), holdingUnvestedSheet(unvested)] });
    expect(result.conflicts).toContainEqual(expect.objectContaining({ subject: "snapshot price" }));
  });

  it("treats two holding views with the same grants and quantities as one snapshot, whatever their prices", async () => {
    const otherPrice: LayoutRow[] = [{ ...UNVESTED_ROWS[0], "Est. Market Value": 3600 }, ...UNVESTED_ROWS.slice(1)];
    const result = await mapWith({ byStatus: [holdingBlockedSheet(BLOCKED_ROWS), holdingUnvestedSheet(otherPrice)] });
    expect(result.conflicts.filter((conflict) => conflict.subject.startsWith("snapshot grant"))).toEqual([]);
  });

  it("reports the per-grant difference of a different snapshot without merging it", async () => {
    const other: LayoutRow[] = [{ ...UNVESTED_ROWS[0], "Unvested Qty.": 70 }, ...UNVESTED_ROWS.slice(1)];
    const result = await mapWith({ byStatus: [holdingBlockedSheet(BLOCKED_ROWS), holdingUnvestedSheet(other)] });
    expect(result.conflicts).toContainEqual({ subject: "snapshot grant G-1001", detail: "unvested 80 (chosen) vs 70 (other)" });
    expect(tranche(result, "2024-05-15").status).toBe("unvested");
  });

  it("flags an overall total that disagrees with the rows", async () => {
    const blocked: LayoutRow[] = BLOCKED_ROWS.map((row) => (row === BLOCKED_TOTAL ? { ...BLOCKED_TOTAL, "Est. Market Value": 3300 } : row));
    const result = await mapWith({ holdingStatus: [holdingBlockedSheet(blocked), holdingUnvestedSheet(UNVESTED_ROWS)] });
    expect(result.checks).toContainEqual({ name: "blocked overall total", expected: 3300, actual: 3200, ok: false });
  });
});

function withValues(row: LayoutRow, values: Record<string, string | number | null>): LayoutRow {
  return { ...(row as Record<string, string | number | null>), ...values };
}

const TAXABLE_2022: LayoutRow = { "Record Type": "Tax Withholding", "Grant Number": "G-1001", "Vest Date": "05/15/2022", "Taxable Gain": 3000 };
const GL_NO_VEST_FMV: LayoutRow[] = GL_ROWS.map((row) => withValues(row, { "Vest Date FMV": "--" }));
const UNVESTED_NO_RELEASE_2022: LayoutRow[] = UNVESTED_ROWS.map((row, index) =>
  index === 1 ? withValues(row, { "Market Value at Release": "--" }) : row,
);

describe("mapEtradeWorkbooks: vest price priority 3 (§5.1)", () => {
  it("takes Taxable Gain divided by the tranche quantity when no release value and no G&L FMV exist", async () => {
    const result = await mapWith({
      gl: [glExpandedSheet(GL_NO_VEST_FMV)],
      holdingStatus: [holdingBlockedSheet(BLOCKED_ROWS), holdingUnvestedSheet(UNVESTED_NO_RELEASE_2022)],
      benefit: [benefitEsppSheet([]), benefitRestrictedSheet([...RS_ROWS, TAXABLE_2022])],
    });
    expect(tranche(result, "2022-05-15").vestPricePerShare).toEqual({
      value: 30,
      proposal: null,
      status: "derived",
      source: "BenefitHistory!Taxable Gain ÷ tranche quantity (§5.1)",
    });
    expect(result.realizedGains[0].qualifiedGain.value).toBe(400);
  });

  it("keeps the release value ahead of the Taxable Gain", async () => {
    const result = await mapWith({ benefit: [benefitEsppSheet([]), benefitRestrictedSheet([...RS_ROWS, withValues(TAXABLE_2022, { "Taxable Gain": 3300 })])] });
    expect(tranche(result, "2022-05-15").vestPricePerShare).toMatchObject({ value: 30, status: "imported" });
  });
});

describe("mapEtradeWorkbooks: column overrides for duplicate headers (M3, §7.4 item 3)", () => {
  const BLOCKED_SIGNATURE = headerSignature("Blocked", HOLDING_BLOCKED_HEADERS);
  // Both "Vest Date" columns (C and I) populated on the same record: the same date, so only the choice differs.
  const AMBIGUOUS_ROWS: LayoutRow[] = [
    ["unexercisedgrant", "G-1001", "15-MAY-2024", "--", "15-MAY-2025", "--", 80, 3200, "15-MAY-2024", null],
    BLOCKED_TOTAL,
  ];
  const AMBIGUOUS: Families = { holdingStatus: [holdingBlockedSheet(AMBIGUOUS_ROWS), holdingUnvestedSheet(UNVESTED_ROWS)] };

  it("makes the field manual-required and reports the conflict when no override names the column", async () => {
    const result = await mapWith(AMBIGUOUS);
    expect(result.conflicts).toContainEqual({ subject: "Blocked!vest date", detail: 'record "unexercisedgrant": two columns populated and no column override (M3)' });
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "holding", sheet: "Blocked", rowNumber: 2 }));
    expect(tranche(result, "2024-05-15").sellableFromDate).toMatchObject({ value: null, status: "manual-required" });
  });

  it("reads the column the override names and reports no conflict", async () => {
    const result = await mapWith(AMBIGUOUS, "2024-01-01", { columnOverrides: { [`${BLOCKED_SIGNATURE}::vest date`]: "I" } });
    expect(result.conflicts.filter((conflict) => conflict.subject === "Blocked!vest date")).toEqual([]);
    expect(result.rejected.filter((rejection) => rejection.view === "holding")).toEqual([]);
    expect(tranche(result, "2024-05-15").sellableFromDate).toMatchObject({ value: "2025-05-15", source: "Blocked!First Sellable Date" });
  });
});

describe("mapEtradeWorkbooks: snapshot selection by identity (§5.4)", () => {
  // The alternative snapshot: one grant with 70 unvested shares, valued at the same account price of 40.
  const ALTERNATIVE: Families = {
    byStatus: [
      holdingBlockedSheet(BLOCKED_ROWS),
      holdingUnvestedSheet([withValues(UNVESTED_ROWS[0], { "Est. Market Value": 2800, "Unvested Qty.": 70 }), ...UNVESTED_ROWS.slice(1)]),
    ],
  };

  it("uses the alternative snapshot when its identity is chosen, and reports the primary per grant", async () => {
    const result = await mapWith(ALTERNATIVE, "2024-01-01", { snapshot: "G-1001|70" });
    expect(result.conflicts).toContainEqual({ subject: "snapshot grant G-1001", detail: "unvested 70 (chosen) vs 80 (other)" });
    expect(result.conflicts.filter((conflict) => conflict.subject === "snapshot price")).toEqual([]);
    expect(tranche(result, "2024-05-15").vestPricePerShare).toMatchObject({ value: null, proposal: 40 });
  });

  it("rejects both views with the expected identities when the snapshot matches neither", async () => {
    const result = await mapWith(ALTERNATIVE, "2024-01-01", { snapshot: "G-9999|1" });
    const conflict = result.conflicts.find((item) => item.subject === "snapshot");
    expect(conflict?.detail).toContain("G-1001|80");
    expect(conflict?.detail).toContain("G-1001|70");
    expect(tranche(result, "2024-05-15").sellableFromDate).toMatchObject({ value: null, status: "manual-required" });
    expect(tranche(result, "2024-05-15").currentPricePerShare).toMatchObject({ value: null, status: "manual-required" });
    expect(result.checks.some((check) => check.name === "blocked overall total")).toBe(false);
  });
});

describe("mapEtradeWorkbooks: dropped files (§7.1, W14)", () => {
  it("echoes the dropped list of the input unchanged", async () => {
    const dropped: EtradeInput["dropped"] = [{ file: "BenefitHistory - collapsed", reason: "subset-of-expanded" }];
    const result = await mapWith({}, "2024-01-01", { dropped });
    expect(result.dropped).toEqual(dropped);
  });
});

describe("mapEtradeWorkbooks: §5.6 reconciliation controls", () => {
  it("passes the G&L summary control when the Summary row matches the Sell rows, without doubling the sales", async () => {
    const summary: LayoutRow = { "Record Type": "Summary", "Plan Type": "RS", Quantity: 80, "Ordinary Income Recognized": 400 };
    const result = await mapWith({ gl: [glExpandedSheet([...GL_ROWS, summary])] }, "2022-06-01");
    expect(result.checks).toContainEqual({ name: "G&L summary quantity", expected: 80, actual: 80, ok: true });
    expect(result.checks).toContainEqual({ name: "G&L summary gain", expected: 400, actual: 400, ok: true });
    expect(result.sales.map((sale) => sale.shares)).toEqual([50, 30]);
  });

  it("reports a G&L Summary quantity that disagrees with the Sell rows", async () => {
    const summary: LayoutRow = { "Record Type": "Summary", "Plan Type": "RS", Quantity: 90 };
    const result = await mapWith({ gl: [glExpandedSheet([...GL_ROWS, summary])] });
    expect(result.checks).toContainEqual({ name: "G&L summary quantity", expected: 90, actual: 80, ok: false });
  });

  it("checks the Overall Total of the Unvested sheet against its grant rows", async () => {
    expect((await mapWith({})).checks).toContainEqual({ name: "unvested overall total", expected: 3200, actual: 3200, ok: true });
    const wrong: LayoutRow[] = [...UNVESTED_ROWS.slice(0, -1), { "Record Type": "Overall Total", "Est. Market Value": 3300 }];
    const result = await mapWith({ holdingStatus: [holdingBlockedSheet(BLOCKED_ROWS), holdingUnvestedSheet(wrong)] });
    expect(result.checks).toContainEqual({ name: "unvested overall total", expected: 3300, actual: 3200, ok: false });
  });

  it("runs the integer-sum control only on integral tranches", async () => {
    const integral = await mapWith({});
    expect(integral.checks).toContainEqual({ name: "tranche G-1001:2022-05-15 integer sum", expected: 80, actual: 80, ok: true });
    const fractionalSale = { ...GL_SALE, "Vest Date": "05/15/2023", Quantity: 50.5, "Date Sold": "03/01/2024", "Ordinary Income Recognized": "--" };
    const fractional = await mapWith({ gl: [glExpandedSheet([...GL_ROWS, fractionalSale, { ...fractionalSale, Quantity: 20 }])] });
    expect(fractional.checks.some((check) => check.name === "tranche G-1001:2023-05-15 integer sum")).toBe(false);
    expect(fractional.checks).toContainEqual({ name: "tranche G-1001:2023-05-15 within quantity", expected: 100, actual: 70.5, ok: true });
  });

  it("flags an over-sold tranche in the remaining check", async () => {
    const overSold = { ...GL_SALE, "Vest Date": "05/15/2023", Quantity: 110, "Date Sold": "03/01/2024", "Ordinary Income Recognized": "--" };
    const result = await mapWith({ gl: [glExpandedSheet([...GL_ROWS, overSold])] });
    expect(result.checks).toContainEqual({ name: "tranche G-1001:2023-05-15 within quantity", expected: 100, actual: 110, ok: false });
  });

  it("rejects a lot whose pre-horizon sales exceed its shares after rounding, and reports it", async () => {
    const overPre = { ...GL_SALE, "Vest Date": "05/15/2023", Quantity: 120, "Date Sold": "03/01/2023", "Ordinary Income Recognized": "--" };
    const result = await mapWith({ gl: [glExpandedSheet([...GL_ROWS, overPre])] });
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "lot", reason: expect.stringContaining("above shares") }));
    expect(result.rsuLots.map((lot) => lot.vestDate)).toEqual(["2022-05-15", "2024-05-15"]);
  });

  it("rounds a half share up (100.5 to 101)", async () => {
    const grant = { ...RS_GRANT, "Granted Qty.": 280.5 };
    const half = { ...RS_TRANCHES[1], "Granted Qty.": 100.5 };
    const result = await mapWith({ benefit: [benefitEsppSheet([]), benefitRestrictedSheet([grant, RS_TRANCHES[0], half, RS_TRANCHES[2], RS_EVENT_2022])] });
    expect(tranche(result, "2023-05-15").shares).toBe(101);
    expect(result.conflicts).toContainEqual({ subject: "G-1001:2023-05-15", detail: "rounded: shares 100.5 -> 101, soldShares 0 -> 0" });
  });
});

describe("mapEtradeWorkbooks: summary rows, refused rows and duplicate keys", () => {
  it("classifies Options Total, SARS Total and Shares Blocked total as summary rows, never data", async () => {
    const gl: LayoutRow[] = [...GL_ROWS, { "Record Type": "Options Total", "Plan Type": "RS", Quantity: 9999, "Ordinary Income Recognized": 9999 }];
    const blocked: LayoutRow[] = [...BLOCKED_ROWS.slice(0, -1), { "Record Type": "Shares Blocked total", "Est. Market Value": 999 }, BLOCKED_TOTAL];
    const sars: LayoutRow = { "Record Type": "SARS Total", "Grant Number": "G-1001", "Granted Qty.": 5 };
    const result = await mapWith(
      { gl: [glExpandedSheet(gl)], holdingStatus: [holdingBlockedSheet(blocked), holdingUnvestedSheet(UNVESTED_ROWS)], benefit: [benefitEsppSheet([]), benefitRestrictedSheet([...RS_ROWS, sars])] },
      "2022-06-01",
    );
    expect(result.sales.map((sale) => sale.shares)).toEqual([50, 30]);
    expect(result.rejected).toEqual([]);
    expect(result.checks).toContainEqual({ name: "grant G-1001 tranches", expected: 280, actual: 280, ok: true });
    expect(result.checks).toContainEqual({ name: "blocked overall total", expected: 3200, actual: 3200, ok: true });
  });

  it("resolves the headers whatever their case", async () => {
    const glRows = GL_ROWS.map((row) => GL_EXPANDED_HEADERS.map((header) => (row as Record<string, LayoutValue>)[header] ?? null));
    const rsRows = RS_ROWS.map((row) => BH_RESTRICTED_HEADERS.map((header) => (row as Record<string, LayoutValue>)[header] ?? null));
    const result = await mapWith({
      gl: [layoutSheet("G&L_Expanded", GL_EXPANDED_HEADERS.map((header) => header.toUpperCase()), glRows)],
      benefit: [benefitEsppSheet([]), layoutSheet("Restricted Stock", BH_RESTRICTED_HEADERS.map((header) => header.toLowerCase()), rsRows)],
    });
    expect(result).toEqual(await mapWith({}));
  });

  it("refuses an unvested row, a tax withholding row and a benefit-type grant row that cannot yield their fields", async () => {
    const badUnvested = await mapWith({ holdingStatus: [holdingBlockedSheet(BLOCKED_ROWS), holdingUnvestedSheet([withValues(UNVESTED_ROWS[0], { "Unvested Qty.": "abc" }), ...UNVESTED_ROWS.slice(1)])] });
    expect(badUnvested.rejected).toContainEqual(expect.objectContaining({ view: "holding", sheet: "Unvested", rowNumber: 2 }));
    const badWithholding = await mapWith({ benefit: [benefitEsppSheet([]), benefitRestrictedSheet([...RS_ROWS, withValues(TAXABLE_2022, { "Taxable Gain": "n/a" })])] });
    expect(badWithholding.rejected).toContainEqual(expect.objectContaining({ view: "benefit", rowNumber: 7, reason: expect.stringContaining("tax withholding") }));
    const badType = await mapWith({ holdingBenefitType: [benefitTypeSheet([withValues(BENEFIT_TYPE_ROWS[0], { "Granted Qty.": "--" })])] });
    expect(badType.rejected).toContainEqual(expect.objectContaining({ view: "holdingBenefitType", rowNumber: 2 }));
  });

  it("refuses a second tranche with the same grant and vest date, and keeps the first", async () => {
    const duplicate = { ...RS_TRANCHES[1], "Granted Qty.": 40 };
    const result = await mapWith({ benefit: [benefitEsppSheet([]), benefitRestrictedSheet([...RS_ROWS, duplicate])] });
    expect(result.conflicts).toContainEqual(expect.objectContaining({ subject: "G-1001:2023-05-15" }));
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "benefit", reason: expect.stringContaining("duplicate key") }));
    expect(tranche(result, "2023-05-15").shares).toBe(100);
  });

  it("refuses a second purchase with the same date", async () => {
    const duplicate = { ...ESPP_PURCHASE, "Purchased Qty.": 7 };
    const result = await mapWith({ benefit: [benefitEsppSheet([ESPP_PURCHASE, duplicate]), benefitRestrictedSheet(RS_ROWS)] });
    expect(result.conflicts).toContainEqual(expect.objectContaining({ subject: "ESPP:2023-09-15" }));
    expect(result.esppLots.map((lot) => lot.shares)).toEqual([50]);
  });

  it("parses a currency-prefixed value with a separator and reads a placeholder as null", async () => {
    const second: LayoutRow = {
      "Record Type": "Purchase", "Purchase Date": "10-OCT-2023", "Purchase Price": 100, "Purchased Qty.": 10,
      "Purchase Date FMV": "$1,234.50", "Tax Collection Shares": "--", "Grant Date FMV": "--", "Contribution Source": "--",
    };
    const result = await mapWith({ benefit: [benefitEsppSheet([second]), benefitRestrictedSheet(RS_ROWS)] });
    expect(result.esppLots[0].marketValueAtPurchasePerShare).toMatchObject({ value: 1234.5, status: "imported" });
    expect(result.esppLots[0].offeringStartFmv).toMatchObject({ value: null, status: "manual-optional" });
    expect(result.esppLots[0].discountTaxedViaPayroll).toMatchObject({ value: null, proposal: true, status: "manual-required" });
  });

  it("names the G&L column actually read for the market value when Adjusted Cost Basis is absent", async () => {
    const noAdjusted = { ...ESPP_SALE, "Adjusted Cost Basis Per Share": "--" };
    const result = await mapWith({ gl: [glExpandedSheet([...GL_ROWS, noAdjusted, ESPP_STC])], benefit: [benefitEsppSheet([ESPP_PURCHASE]), benefitRestrictedSheet(RS_ROWS)] });
    expect(result.esppLots[0].marketValueAtPurchasePerShare).toMatchObject({ value: 187.25, source: "G&L_Expanded!Purchase Date Fair Mkt. Value" });
  });

  it("accepts the documented sale spelling SELL on an ESPP event, case-insensitively", async () => {
    const event = { ...ESPP_EVENT, "Event Type": "SELL" };
    const result = await mapWith({ gl: [glExpandedSheet([...GL_ROWS, ESPP_SALE, ESPP_STC])], benefit: [benefitEsppSheet([ESPP_PURCHASE, event]), benefitRestrictedSheet(RS_ROWS)] });
    expect(result.residuals).toContainEqual({ kind: "unreconciled", grantNumber: "", saleDate: "2023-12-04", quantity: 5 });
  });

  it("reports a residual matching two tranches of one grant as unreconciled, never assigned", async () => {
    const event = { "Record Type": "Event", "Grant Number": "G-1001", "Event Type": "Shares sold", Date: "03/10/2023", "Qty. or Amount": 100 };
    const result = await mapWith({ gl: [glExpandedSheet([])], benefit: [benefitEsppSheet([]), benefitRestrictedSheet([RS_GRANT, ...RS_TRANCHES, event])] });
    expect(result.residuals).toEqual([{ kind: "unreconciled", grantNumber: "G-1001", saleDate: "2023-03-10", quantity: 100 }]);
    expect(tranche(result, "2022-05-15").soldBeforeHorizon).toBe(0);
    expect(tranche(result, "2023-05-15").soldBeforeHorizon).toBe(0);
  });

  it("names both holding views in the rejection of an unknown snapshot", async () => {
    const result = await mapWith({ byStatus: [holdingBlockedSheet(BLOCKED_ROWS), holdingUnvestedSheet(UNVESTED_ROWS)] }, "2024-01-01", { snapshot: "G-9999|1" });
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "holding", reason: expect.stringContaining("G-1001|80") }));
  });
});

describe("mapEtradeWorkbooks: fail-loud G&L views and check-only fields", () => {
  it("rejects the G&L view when its record-type header is renamed", async () => {
    const sheet = glExpandedSheet(GL_ROWS);
    sheet.rows[0].cells = sheet.rows[0].cells.map((cell) => (cell.value === "Record Type" ? { ...cell, value: "Kind" } : cell));
    const result = await mapWith({ gl: [sheet] });
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "gl", reason: expect.stringContaining("record type") }));
    expect(result.sales).toEqual([]);
  });

  it("keeps a sale whose check-only income column is unparseable, with its price and date", async () => {
    const sale = { ...GL_SALE, "Ordinary Income Recognized": "N/A" };
    const result = await mapWith({ gl: [glExpandedSheet([sale, GL_SALE_SPLIT])] }, "2022-06-01");
    expect(result.sales.map((item) => [item.saleDate, item.shares, item.salePricePerShare.value])).toEqual([
      ["2022-11-02", 50, 35],
      ["2022-11-02", 30, 35],
    ]);
    expect(result.rejected).toEqual([]);
  });

  it("rejects a sale row whose Plan Type is unusable, with its row number, and keeps it out of the sales", async () => {
    const drift = { ...GL_SALE_SPLIT, "Plan Type": "RSU" };
    const result = await mapWith({ gl: [glExpandedSheet([GL_SALE, drift])] }, "2022-06-01");
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "gl", rowNumber: 3, reason: expect.stringContaining("RSU") }));
    expect(result.sales.map((item) => item.shares)).toEqual([50]);
  });

  it("reports a G&L Summary gain that disagrees with the Sell rows", async () => {
    const summary: LayoutRow = { "Record Type": "Summary", "Plan Type": "RS", Quantity: 80, "Ordinary Income Recognized": 500 };
    const result = await mapWith({ gl: [glExpandedSheet([...GL_ROWS, summary])] });
    expect(result.checks).toContainEqual({ name: "G&L summary gain", expected: 500, actual: 400, ok: false });
  });

  it("accepts a remaining quantity exceeding the tranche by 1e-6 or less, and flags more", async () => {
    const within = { ...GL_SALE, "Vest Date": "05/15/2023", Quantity: 100.0000005, "Date Sold": "03/01/2024", "Ordinary Income Recognized": "--" };
    const ok = await mapWith({ gl: [glExpandedSheet([...GL_ROWS, within])] });
    expect(ok.checks).toContainEqual({ name: "tranche G-1001:2023-05-15 within quantity", expected: 100, actual: 100.0000005, ok: true });
    const beyond = { ...within, Quantity: 100.000002 };
    const over = await mapWith({ gl: [glExpandedSheet([...GL_ROWS, beyond])] });
    expect(over.checks).toContainEqual({ name: "tranche G-1001:2023-05-15 within quantity", expected: 100, actual: 100.000002, ok: false });
  });
});

describe("proposedDuplicateColumns (§3 D, AC10 / AC15, DEV-1)", () => {
  // "Unvested Qty." in columns A, B and C; array rows populate them independently (an object row blanks duplicates).
  const HEADERS = ["Unvested Qty.", "Unvested Qty.", "Unvested Qty.", "Record Type", "Grant Number", "Grant Date", "Vest Date", "Est. Market Value", "Market Value at Release"];
  const KEY = `${headerSignature("Unvested", HEADERS)}::unvested qty.`;
  const cols = (a: number | null, b: number | null, c: number | null, grant: string, value: number): LayoutRow =>
    [a, b, c, "Grant", grant, "15-MAR-2021", "--", value, "--"];
  const held = (rows: LayoutRow[]) => ({ holdingStatus: [layoutSheet("Unvested", HEADERS, rows)] });

  it("proposes the leftmost column common to every ambiguous record, whatever the user's override", async () => {
    const rows = [cols(80, 70, null, "G-1001", 3200), cols(90, null, 60, "G-1002", 3600), cols(91, 50, 55, "G-1003", 3640)];
    const input = await inputWith(held(rows));
    expect(proposedDuplicateColumns(input)).toEqual({ [KEY]: "A" });
    expect(proposedDuplicateColumns({ ...input, columnOverrides: { [KEY]: "B" } })).toEqual({ [KEY]: "A" });
  });

  it("proposes nothing when no column is common to all ambiguous records", async () => {
    const input = await inputWith(held([cols(80, 70, null, "G-1001", 3200), cols(90, null, 60, "G-1002", 2800), cols(null, 100, 50, "G-1003", 2400)]));
    expect(proposedDuplicateColumns(input)).toEqual({});
  });

  it("proposes nothing for a single populated column, and nothing on the unmapped default layout (AC15)", async () => {
    const single = await inputWith(held([cols(80, null, null, "G-1001", 3200)]));
    expect(proposedDuplicateColumns(single)).toEqual({});
    expect(proposedDuplicateColumns(await inputWith({}))).toEqual({});
  });

  it("keeps the existing M3 conflict and the null field when no proposal can be made", async () => {
    const input = await inputWith(held([cols(80, 70, null, "G-1001", 3200), cols(90, null, 60, "G-1002", 2800), cols(null, 100, 50, "G-1003", 2400)]));
    const result = mapEtradeWorkbooks(input);
    expect(result.conflicts).toContainEqual({ subject: "Unvested!unvested qty.", detail: 'record "grant": two columns populated and no column override (M3)' });
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "holding", sheet: "Unvested", rowNumber: 2, reason: expect.stringContaining("unvested quantity") }));
  });
});
