// File recognition (design-etrade-import §7.4 step 1, §2): a parsed workbook is matched by its header signature,
// never by file name. Two passes: each sheet gets a kind from its header set (first match wins); then the FILE
// decides its slot from the set of its sheet kinds, so the outcome does not depend on the order of the sheets.
// Pure over the workbook; no DOM, no file access.

import {
  BENEFIT_TYPE_HEADERS,
  BLOCKED_HEADERS,
  ESPP_HEADERS,
  GL_HEADERS,
  headerSignature,
  RS_HEADERS,
  UNVESTED_HEADERS,
} from "./etrade";
import type { XlsxCell, XlsxWorkbook } from "./xlsx";

// glCollapsed has no header set in the mapper (the collapsed G&L is never read, B6): it is recognised here only.
export type ViewSlot = "gl" | "benefit" | "holdingStatus" | "byStatus" | "holdingBenefitType" | "glCollapsed";

// Why a file is set aside (§2): a collapsed variant of an expanded file, or the collapsed G&L kept as cross-check only.
export type DroppedReason = "subset-of-expanded" | "cross-check-only";

export type SheetKind = "gl" | "glCollapsed" | "blocked" | "unvested" | "espp" | "rs" | "benefitType";

// Collapsed G&L: no grant columns, the Plan Type and Capital Gains Status columns of the collapsed view (§2).
export const GL_COLLAPSED_HEADERS = ["record type", "plan type", "quantity", "date sold", "capital gains status"];

export interface SheetRecognition {
  sheet: string;
  // The located header row (1-based row number), null when no known header set matches.
  headerRow: number | null;
  headers: string[];
  signature: string | null;
  kind: SheetKind | null;
  // Slots the sheet alone could fill (before the file-level decision): a restricted-stock sheet can be the benefit
  // view (with its ESPP sheet) or the cross-check (alone).
  views: ViewSlot[];
  recordTypes: string[];
  rowCount: number;
}

export interface FileRecognition {
  file: string;
  sheets: SheetRecognition[];
  // Slots this file can fill. Empty = unknown (the user chooses), or dropped (see `dropped`).
  // Two holding slots = a snapshot choice.
  candidates: ViewSlot[];
  // Set when the file is recognised but set aside (§2): it is echoed as dropped and never read.
  dropped: DroppedReason | null;
}

interface SheetSet {
  kind: SheetKind;
  required: string[];
}

// Order matters only within one sheet: the first set whose headers all appear decides the sheet kind.
const SHEET_SETS: SheetSet[] = [
  { kind: "gl", required: GL_HEADERS },
  { kind: "glCollapsed", required: GL_COLLAPSED_HEADERS },
  { kind: "blocked", required: BLOCKED_HEADERS },
  { kind: "unvested", required: UNVESTED_HEADERS },
  { kind: "espp", required: ESPP_HEADERS },
  { kind: "rs", required: RS_HEADERS },
  { kind: "benefitType", required: BENEFIT_TYPE_HEADERS },
];

// Sheet-alone views (display): the file-level decision in `decideFile` is the one that counts.
const VIEWS_OF: Record<SheetKind, ViewSlot[]> = {
  gl: ["gl"],
  glCollapsed: ["glCollapsed"],
  blocked: ["holdingStatus", "byStatus"],
  unvested: ["holdingStatus", "byStatus"],
  espp: ["benefit"],
  rs: ["benefit", "holdingBenefitType"],
  benefitType: ["holdingBenefitType"],
};

export function columnLetter(index: number): string {
  let letters = "";
  let rest = index + 1;
  while (rest > 0) {
    const remainder = (rest - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    rest = Math.floor((rest - 1) / 26);
  }
  return letters;
}

export function normalizeHeader(cell: XlsxCell): string {
  return cell === null ? "" : String(cell).trim().toLowerCase();
}

function locate(rows: { rowNumber: number; cells: XlsxCell[] }[], required: string[]): number | null {
  for (let index = 0; index < rows.length; index += 1) {
    const names = new Set(rows[index].cells.map(normalizeHeader));
    if (required.every((name) => names.has(name))) return index;
  }
  return null;
}

function recordTypesOf(rows: { cells: XlsxCell[] }[], headerIndex: number, headers: string[]): string[] {
  const column = headers.map(normalizeHeader).indexOf("record type");
  if (column < 0) return [];
  const seen = new Set<string>();
  for (const row of rows.slice(headerIndex + 1)) {
    const value = row.cells[column];
    if (value !== null && value !== undefined && String(value).trim() !== "") seen.add(String(value).trim());
  }
  return [...seen].sort();
}

function recogniseSheet(sheet: XlsxWorkbook["sheets"][number]): SheetRecognition {
  for (const set of SHEET_SETS) {
    const index = locate(sheet.rows, set.required);
    if (index === null) continue;
    const headers = sheet.rows[index].cells.map((cell) => (cell === null ? "" : String(cell)));
    return {
      sheet: sheet.name,
      headerRow: sheet.rows[index].rowNumber,
      headers,
      signature: headerSignature(sheet.name, headers),
      kind: set.kind,
      views: VIEWS_OF[set.kind],
      recordTypes: recordTypesOf(sheet.rows, index, headers),
      rowCount: sheet.rows.length - index - 1,
    };
  }
  return { sheet: sheet.name, headerRow: null, headers: [], signature: null, kind: null, views: [], recordTypes: [], rowCount: sheet.rows.length };
}

// File-level decision (§2, §7.4 step 1). Only the SET of sheet kinds matters, never their order:
// - a G&L expanded file is the G&L; a G&L collapsed file is the cross-check only (B6, never read);
// - a holding file carries BOTH Blocked and Unvested (the snapshot pair);
// - the benefit view carries BOTH an ESPP sheet and a Restricted Stock sheet (the superset RS sheet alone is not it);
// - a restricted-stock sheet without an ESPP sheet is the expanded cross-check by benefit type;
// - a file whose only grant-level sheet is the narrow benefit-type header set is a collapsed variant: dropped.
function decideFile(kinds: Set<SheetKind>): { candidates: ViewSlot[]; dropped: DroppedReason | null } {
  if (kinds.has("gl")) return { candidates: ["gl"], dropped: null };
  if (kinds.has("glCollapsed")) return { candidates: ["glCollapsed"], dropped: "cross-check-only" };
  if (kinds.has("blocked") && kinds.has("unvested")) return { candidates: ["holdingStatus", "byStatus"], dropped: null };
  if (kinds.has("espp") && kinds.has("rs")) return { candidates: ["benefit"], dropped: null };
  if (kinds.has("rs")) return { candidates: ["holdingBenefitType"], dropped: null };
  if (kinds.has("benefitType")) return { candidates: [], dropped: "subset-of-expanded" };
  return { candidates: [], dropped: null };
}

export function recogniseFile(file: string, workbook: XlsxWorkbook): FileRecognition {
  const sheets = workbook.sheets.map(recogniseSheet);
  const kinds = new Set(sheets.map((sheet) => sheet.kind).filter((kind): kind is SheetKind => kind !== null));
  return { file, sheets, ...decideFile(kinds) };
}
