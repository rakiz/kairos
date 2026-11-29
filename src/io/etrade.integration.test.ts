/// <reference types="node" />
// Structure-only check of the local E*TRADE samples (design-etrade-import §9). Reads sheet names, header
// rows and row counts. It never prints, logs or asserts on a VALUE (quantity, price, date, grant number).
// Skipped when samples/etrade/ is absent, which is always the case in CI (samples/ is git-ignored).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BLOCKED_HEADERS, ESPP_HEADERS, GL_HEADERS, RS_HEADERS, UNVESTED_HEADERS } from "./etrade";
import { recogniseFile } from "./recognise";
import { readXlsx, type XlsxWorkbook } from "./xlsx";

// Vitest runs from the project root (npm run test), so the samples path is resolved from the cwd.
const SAMPLES_DIR = resolve(process.cwd(), "samples/etrade");
const SAMPLES_PRESENT = existsSync(SAMPLES_DIR);

// Headers the mapper requires: the sets exported by etrade.ts (imported, so they cannot drift from the mapper).
const REQUIRED: { sheet: string; headers: string[] }[] = [
  { sheet: "G&L_Expanded", headers: GL_HEADERS },
  { sheet: "ESPP", headers: ESPP_HEADERS },
  { sheet: "Restricted Stock", headers: RS_HEADERS },
  { sheet: "Blocked", headers: BLOCKED_HEADERS },
  { sheet: "Unvested", headers: UNVESTED_HEADERS },
];

async function readAll(): Promise<{ file: string; workbook: XlsxWorkbook }[]> {
  const names = readdirSync(SAMPLES_DIR).filter((name) => name.toLowerCase().endsWith(".xlsx")).sort();
  const out: { file: string; workbook: XlsxWorkbook }[] = [];
  for (const file of names) {
    out.push({ file, workbook: await readXlsx(new Uint8Array(readFileSync(`${SAMPLES_DIR}/${file}`))) });
  }
  return out;
}

const norm = (text: string): string => text.trim().toLowerCase();

// Index of the first row whose cells carry every required header (the mapper's own rule, §7.3).
function headerRowOf(rows: { cells: unknown[] }[], headers: string[]): number {
  return rows.findIndex((row) => {
    const cells = new Set(row.cells.map((cell) => (typeof cell === "string" ? norm(cell) : "")));
    return headers.every((header) => cells.has(norm(header)));
  });
}

describe.skipIf(!SAMPLES_PRESENT)("E*TRADE samples: structure only", () => {
  it("every sample file parses and carries rows", async () => {
    const files = await readAll();
    expect(files.length).toBe(9);
    for (const { workbook } of files) {
      const total = workbook.sheets.reduce((sum, sheet) => sum + sheet.rows.length, 0);
      expect(total).toBeGreaterThan(0);
    }
  });

  for (const spec of REQUIRED) {
    it(`sheet "${spec.sheet}" carries every header the mapper requires`, async () => {
      const files = await readAll();
      const sheets = files.flatMap(({ workbook }) => workbook.sheets.filter((sheet) => sheet.name === spec.sheet));
      expect(sheets.length, `sheet ${spec.sheet} present`).toBeGreaterThan(0);
      // The mapper's rule: the first row carrying the whole header set; each header must be on it.
      const headerRows = sheets
        .map((sheet) => headerRowOf(sheet.rows, spec.headers))
        .map((index, position) => (index >= 0 ? sheets[position].rows[index] : undefined));
      const headerRow = headerRows.find((row) => row !== undefined);
      expect(headerRow !== undefined, `a header row for sheet ${spec.sheet}`).toBe(true);
      for (const header of spec.headers) {
        const present = headerRow?.cells.some((cell) => typeof cell === "string" && norm(cell) === norm(header)) ?? false;
        expect(present, `header "${header}" in sheet ${spec.sheet}`).toBe(true);
      }
    });
  }

  it("the G&L record-type column parses; the Summary row carries the quantity (assumptions 1 and 2)", async () => {
    const files = await readAll();
    const gl = files.flatMap(({ workbook }) => workbook.sheets.filter((sheet) => sheet.name === "G&L_Expanded"));
    expect(gl.length).toBeGreaterThan(0);
    const sheet = gl[0];
    const headerIndex = headerRowOf(sheet.rows, ["Record Type", "Quantity"]);
    expect(headerIndex, "G&L header row located").toBeGreaterThanOrEqual(0);
    const headers = sheet.rows[headerIndex].cells.map((cell) => (typeof cell === "string" ? norm(cell) : ""));
    const recordColumn = headers.indexOf("record type");
    const gainColumn = headers.indexOf("ordinary income recognized");
    expect(recordColumn, "column Record Type").toBeGreaterThanOrEqual(0);
    expect(gainColumn, "column Ordinary Income Recognized").toBeGreaterThanOrEqual(0);
    const records = sheet.rows.slice(headerIndex + 1).map((row) => row.cells[recordColumn]);
    const parsed = records.filter((value) => typeof value === "string" && value.trim() !== "");
    expect(parsed.length, "record types parse").toBeGreaterThan(0);
    const summary = sheet.rows.slice(headerIndex + 1).find((row) => norm(String(row.cells[recordColumn] ?? "")) === "summary");
    expect(summary !== undefined, "Summary row present").toBe(true);
    const quantityColumn = headers.indexOf("quantity");
    expect(summary?.cells[quantityColumn] !== null && summary?.cells[quantityColumn] !== undefined, "Summary quantity cell populated").toBe(true);
    // The Summary gain cell is not asserted: on the sample it is empty, so the mapper skips the gain control (§5.6).
    expect(gainColumn, "gain column header present on the G&L sheet").toBeGreaterThanOrEqual(0);
    // Structural only: the Summary gain cell is empty (emptiness is asserted, the value never is).
    const gainCell = summary?.cells[gainColumn];
    expect(gainCell === null || gainCell === undefined || String(gainCell).trim() === "", "Summary gain cell empty").toBe(true);
  });

  // Names and slot labels only: the classification the recogniser gives each real file (design §2).
  const EXPECTED_SLOTS: Record<string, { candidates: string[]; dropped: string | null }> = {
    "G&L_Expanded.xlsx": { candidates: ["gl"], dropped: null },
    "G&L_Collapsed.xlsx": { candidates: ["glCollapsed"], dropped: "cross-check-only" },
    "BenefitHistory.xlsx": { candidates: ["benefit"], dropped: null },
    "BenefitHistory - collapsed.xlsx": { candidates: [], dropped: "subset-of-expanded" },
    "HoldingByStatus_expanded.xlsx": { candidates: ["holdingStatus", "byStatus"], dropped: null },
    "ByStatus_expanded.xlsx": { candidates: ["holdingStatus", "byStatus"], dropped: null },
    "HoldingByStatus_collapsed.xlsx": { candidates: [], dropped: "subset-of-expanded" },
    "HoldingByBenefitType_expanded.xlsx": { candidates: ["holdingBenefitType"], dropped: null },
    "HoldingByBenefitType_collapsed.xlsx": { candidates: [], dropped: "subset-of-expanded" },
  };

  it("each real file classifies to its expected slot or dropped reason (names only)", async () => {
    const files = await readAll();
    const seen: Record<string, { candidates: string[]; dropped: string | null }> = {};
    for (const { file, workbook } of files) {
      const recognised = recogniseFile(file, workbook);
      seen[file] = { candidates: recognised.candidates, dropped: recognised.dropped };
    }
    expect(Object.keys(seen).sort()).toEqual(Object.keys(EXPECTED_SLOTS).sort());
    for (const file of Object.keys(EXPECTED_SLOTS)) expect(seen[file], `classification of ${file}`).toEqual(EXPECTED_SLOTS[file]);
  });
});
