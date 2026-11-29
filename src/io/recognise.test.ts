import { describe, expect, it } from "vitest";
import { recogniseFile, columnLetter } from "./recognise";
import { readXlsx, type XlsxWorkbook } from "./xlsx";
import {
  BH_RESTRICTED_HEADERS,
  benefitEsppSheet,
  benefitRestrictedSheet,
  benefitTypeSheet,
  buildXlsx,
  glExpandedSheet,
  holdingBlockedSheet,
  holdingUnvestedSheet,
  layoutSheet,
  type XlsxSheetSpec,
} from "./__fixtures__/xlsxWriter";

// Every value below is fabricated. The sheet layouts mirror the real export shapes (names and headers only).
async function workbookOf(sheets: XlsxSheetSpec[]): Promise<XlsxWorkbook> {
  return readXlsx(await buildXlsx({ sheets }));
}

// Collapsed variants (§2): narrower header sets than the expanded export of the same family.
const glCollapsedSheet = (): XlsxSheetSpec =>
  layoutSheet("G&L_Collapsed", ["Record Type", "Plan Type", "Quantity", "Date Sold", "Capital Gains Status"], []);
const benefitEsppCollapsedSheet = (): XlsxSheetSpec =>
  layoutSheet("ESPP", ["Record Type", "Purchase Date", "Purchase Price", "Purchased Qty.", "Sellable Qty."], []);
const benefitRestrictedCollapsedSheet = (): XlsxSheetSpec =>
  layoutSheet("Restricted Stock", ["Record Type", "Grant Date", "Granted Qty.", "Grant Number"], []);
const holdingBlockedCollapsedSheet = (): XlsxSheetSpec =>
  layoutSheet("Blocked", ["Record Type", "Grant Number", "Blocked Qty."], []);
const holdingUnvestedCollapsedSheet = (): XlsxSheetSpec =>
  layoutSheet("Unvested", ["Record Type", "Grant Number", "Granted Qty.", "Unvested Qty."], []);
// The expanded cross-check: a superset of the generic restricted-stock header set (a sheet that alone matches RS_HEADERS).
const benefitTypeExpandedSheet = (): XlsxSheetSpec => layoutSheet("Restricted Stock", [...BH_RESTRICTED_HEADERS, "Sellable Shares"], []);

describe("recogniseFile: header-signature recognition", () => {
  it("recognises the G&L expanded export by its header row, whatever the file name", async () => {
    const recognised = recogniseFile("any-name.xlsx", await workbookOf([glExpandedSheet([])]));
    expect(recognised.candidates).toEqual(["gl"]);
    expect(recognised.dropped).toBeNull();
    expect(recognised.sheets[0]).toMatchObject({ headerRow: expect.any(Number), views: ["gl"], kind: "gl" });
    expect(recognised.sheets[0].signature).toContain("|record type|");
  });

  it("recognises a benefit history file with its ESPP and restricted sheets as the benefit slot", async () => {
    const recognised = recogniseFile("bh.xlsx", await workbookOf([benefitEsppSheet([]), benefitRestrictedSheet([])]));
    expect(recognised.candidates).toEqual(["benefit"]);
  });

  it("recognises the benefit view whatever the sheet order (the file, not the sheet order, decides)", async () => {
    const recognised = recogniseFile("bh.xlsx", await workbookOf([benefitRestrictedSheet([]), benefitEsppSheet([])]));
    expect(recognised.candidates).toEqual(["benefit"]);
  });

  it("does not take a superset restricted-stock sheet alone for the benefit view: it is the expanded cross-check", async () => {
    const recognised = recogniseFile("HoldingByBenefitType_expanded.xlsx", await workbookOf([benefitTypeExpandedSheet()]));
    expect(recognised.candidates).toEqual(["holdingBenefitType"]);
    expect(recognised.dropped).toBeNull();
  });

  it("offers the two holding slots for a holding file, so the user chooses the snapshot role", async () => {
    const recognised = recogniseFile("holding.xlsx", await workbookOf([holdingBlockedSheet([]), holdingUnvestedSheet([])]));
    expect(recognised.candidates).toEqual(["holdingStatus", "byStatus"]);
  });

  it("sets aside a benefit-type-only file as the collapsed variant (subset-of-expanded), never as the cross-check", async () => {
    const recognised = recogniseFile("type.xlsx", await workbookOf([benefitTypeSheet([])]));
    expect(recognised.candidates).toEqual([]);
    expect(recognised.dropped).toBe("subset-of-expanded");
  });

  it("returns no candidate for a workbook with no known header set (unknown: the user chooses)", async () => {
    const recognised = recogniseFile("other.xlsx", await workbookOf([layoutSheet("Notes", ["Note"], [{ Note: "free text" }])]));
    expect(recognised.candidates).toEqual([]);
    expect(recognised.dropped).toBeNull();
    expect(recognised.sheets[0]).toMatchObject({ headerRow: null, signature: null, kind: null });
  });
});

// The nine real export shapes (samples/etrade, structure only): expected slot or dropped reason per file shape.
describe("recogniseFile: the nine real export shapes", () => {
  const SHAPES: { file: string; sheets: () => XlsxSheetSpec[]; candidates: string[]; dropped: string | null }[] = [
    { file: "G&L_Expanded.xlsx", sheets: () => [glExpandedSheet([])], candidates: ["gl"], dropped: null },
    { file: "G&L_Collapsed.xlsx", sheets: () => [glCollapsedSheet()], candidates: ["glCollapsed"], dropped: "cross-check-only" },
    { file: "BenefitHistory.xlsx", sheets: () => [benefitEsppSheet([]), benefitRestrictedSheet([])], candidates: ["benefit"], dropped: null },
    { file: "BenefitHistory - collapsed.xlsx", sheets: () => [benefitEsppCollapsedSheet(), benefitRestrictedCollapsedSheet()], candidates: [], dropped: "subset-of-expanded" },
    { file: "HoldingByStatus_expanded.xlsx", sheets: () => [holdingBlockedSheet([]), holdingUnvestedSheet([])], candidates: ["holdingStatus", "byStatus"], dropped: null },
    { file: "ByStatus_expanded.xlsx", sheets: () => [holdingBlockedSheet([]), holdingUnvestedSheet([])], candidates: ["holdingStatus", "byStatus"], dropped: null },
    { file: "HoldingByStatus_collapsed.xlsx", sheets: () => [holdingBlockedCollapsedSheet(), holdingUnvestedCollapsedSheet()], candidates: [], dropped: "subset-of-expanded" },
    { file: "HoldingByBenefitType_expanded.xlsx", sheets: () => [benefitTypeExpandedSheet()], candidates: ["holdingBenefitType"], dropped: null },
    { file: "HoldingByBenefitType_collapsed.xlsx", sheets: () => [benefitTypeSheet([])], candidates: [], dropped: "subset-of-expanded" },
  ];

  for (const shape of SHAPES) {
    it(`${shape.file} classifies to ${shape.dropped ?? shape.candidates.join("/")}`, async () => {
      const recognised = recogniseFile(shape.file, await workbookOf(shape.sheets()));
      expect(recognised.candidates).toEqual(shape.candidates);
      expect(recognised.dropped).toBe(shape.dropped);
    });
  }
});

describe("columnLetter", () => {
  it("maps zero-based indexes to spreadsheet column letters", () => {
    expect([0, 1, 25, 26, 27].map(columnLetter)).toEqual(["A", "B", "Z", "AA", "AB"]);
  });
});
