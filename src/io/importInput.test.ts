import { describe, expect, it } from "vitest";
import { defaultRoles, inputFrom, overrideKey, todayIso, type IngestedFile } from "./importInput";
import { readXlsx } from "./xlsx";
import { benefitEsppSheet, benefitRestrictedSheet, benefitTypeSheet, buildXlsx, glExpandedSheet, holdingBlockedSheet, holdingUnvestedSheet, layoutSheet } from "./__fixtures__/xlsxWriter";

// Every value below is fabricated.
async function fileOf(id: number, name: string, sheets: Parameters<typeof buildXlsx>[0]["sheets"]): Promise<IngestedFile> {
  return { id, name, workbook: await readXlsx(await buildXlsx({ sheets })) };
}

describe("defaultRoles", () => {
  it("assigns each recognised file its slot, the holding pair in order, and leaves an unknown file unassigned", async () => {
    const files = [
      await fileOf(1, "gl.xlsx", [glExpandedSheet([])]),
      await fileOf(2, "bh.xlsx", [benefitEsppSheet([]), benefitRestrictedSheet([])]),
      await fileOf(3, "first-holding.xlsx", [holdingBlockedSheet([]), holdingUnvestedSheet([])]),
      await fileOf(4, "second-holding.xlsx", [holdingBlockedSheet([]), holdingUnvestedSheet([])]),
      await fileOf(5, "gl-copy.xlsx", [glExpandedSheet([])]),
      { id: 6, name: "unreadable.xlsx", error: { kind: "not-a-zip", path: "unreadable.xlsx" } },
    ];
    // Files are visited by name: "gl-copy.xlsx" sorts before "gl.xlsx", so it takes the G&L slot (order-independent).
    expect(defaultRoles(files)).toEqual({ 1: null, 2: "benefit", 3: "holdingStatus", 4: "byStatus", 5: "gl" });
  });
});

describe("defaultRoles: order-independent", () => {
  it("gives the same roles whichever order the real-shaped files arrive in", async () => {
    const files = [
      await fileOf(1, "G&L_Expanded.xlsx", [glExpandedSheet([])]),
      await fileOf(2, "G&L_Collapsed.xlsx", [layoutSheet("G&L_Collapsed", ["Record Type", "Plan Type", "Quantity", "Date Sold", "Capital Gains Status"], [])]),
      await fileOf(3, "BenefitHistory.xlsx", [benefitEsppSheet([]), benefitRestrictedSheet([])]),
      await fileOf(4, "BenefitHistory - collapsed.xlsx", [layoutSheet("ESPP", ["Record Type", "Purchase Date", "Purchase Price", "Purchased Qty.", "Sellable Qty."], [])]),
      await fileOf(5, "HoldingByStatus_expanded.xlsx", [holdingBlockedSheet([]), holdingUnvestedSheet([])]),
      await fileOf(6, "ByStatus_expanded.xlsx", [holdingBlockedSheet([]), holdingUnvestedSheet([])]),
      await fileOf(7, "HoldingByBenefitType_collapsed.xlsx", [benefitTypeSheet([])]),
    ];
    const forward = defaultRoles(files);
    const reversed = defaultRoles([...files].reverse());
    expect(reversed).toEqual(forward);
    expect(forward).toEqual({ 1: "gl", 2: "glCollapsed", 3: "benefit", 4: null, 5: "byStatus", 6: "holdingStatus", 7: null });
  });
});

describe("inputFrom", () => {
  it("passes the workbook of each role and echoes a set-aside file with its reason", async () => {
    const files = [
      await fileOf(1, "gl.xlsx", [glExpandedSheet([])]),
      await fileOf(2, "G&L_Collapsed.xlsx", [layoutSheet("G&L_Collapsed", ["Record Type", "Plan Type", "Quantity", "Date Sold", "Capital Gains Status"], [])]),
      await fileOf(3, "BenefitHistory - collapsed.xlsx", [benefitTypeSheet([])]),
    ];
    const input = inputFrom(files, { 1: "gl", 2: "glCollapsed", 3: null }, { k: "C" }, "snap", "2026-12-31");
    expect(input.gl).toBe(files[0].workbook);
    expect(input.benefit).toBeUndefined();
    expect(input.dropped).toEqual([
      { file: "G&L_Collapsed.xlsx", reason: "cross-check-only" },
      { file: "BenefitHistory - collapsed.xlsx", reason: "subset-of-expanded" },
    ]);
    expect(input).toMatchObject({ snapshot: "snap", horizonDate: "2026-12-31", columnOverrides: { k: "C" } });
  });
});

describe("overrideKey and todayIso", () => {
  it("keys an override by signature and lower-cased header, as the mapper reads it", () => {
    expect(overrideKey("Blocked|Record Type|Vest Date", " Vest Date ")).toBe("Blocked|Record Type|Vest Date::vest date");
  });

  it("gives the local calendar date as an ISO string", () => {
    expect(todayIso(new Date(2026, 10, 9, 12))).toBe("2026-11-09");
  });
});
