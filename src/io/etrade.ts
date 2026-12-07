// E*TRADE view mapper (design §7): parsed workbooks in, lots, sales, residuals and checks out.
// Pure over its arguments: no file access, no clock, no DOM. The UI recognises the files and
// passes them in; the reader (xlsx.ts) is the only producer of the workbooks.

import { isIsoDate } from "../util/guards";
import type { XlsxCell, XlsxWorkbook } from "./xlsx";

// RULE-DEVIATION: R5 - boundary assertions only at the entry point (the horizon); the helpers are total over
// any parsed cell. A raw field that cannot be parsed, and a sale-like row with an unusable Plan Type, reject
// their row with the row number. An absent or unparseable check-only field is a null value and its control is
// skipped. Blank and placeholder rows that are not sales are skipped without a trace.

export type FieldStatus = "imported" | "derived" | "derived-residual" | "unreconciled" | "manual-required" | "manual-optional";

// value: the field as committed. proposal: a suggestion shown to the user, never committed without acceptance (W5).
export interface Tracked<T> {
  value: T | null;
  proposal: T | null;
  status: FieldStatus;
  source: string;
}

export interface EtradeInput {
  gl?: XlsxWorkbook;
  glCollapsed?: XlsxWorkbook;
  benefit?: XlsxWorkbook;
  holdingStatus?: XlsxWorkbook;
  holdingBenefitType?: XlsxWorkbook;
  byStatus?: XlsxWorkbook;
  dropped: { file: string; reason: "subset-of-expanded" | "cross-check-only" }[];
  snapshot: string;
  horizonDate: string;
  columnOverrides: Record<string, string>;
  // Admitted-file names per slot (additive): stamped on rejected[] entries as fileName, so two same-named
  // sheets coming from two files carry distinct identities (importInput.rejectedLabel).
  glFileName?: string;
  benefitFileName?: string;
  holdingStatusFileName?: string;
  byStatusFileName?: string;
  holdingBenefitTypeFileName?: string;
}

export interface ParsedRsuLot {
  grantNumber: string;
  vestDate: string;
  shares: number;
  soldBeforeHorizon: number;
  sellableFromDate: Tracked<string>;
  vestPricePerShare: Tracked<number>;
  grantDate: Tracked<string>;
  currentPricePerShare: Tracked<number>;
  isQualified: Tracked<boolean>;
  status: "vested" | "unvested";
}

export interface ParsedEsppLot {
  purchaseDate: string;
  shares: number;
  soldBeforeHorizon: number;
  sellableFromDate: Tracked<string>;
  purchasePricePerShare: Tracked<number>;
  marketValueAtPurchasePerShare: Tracked<number>;
  offeringStartFmv: Tracked<number>;
  discountTaxedViaPayroll: Tracked<boolean>;
}

export interface EtradeImportResult {
  horizonStartYear: number;
  // The canonical account price of the snapshot (§5.3), derived once; applies to ESPP and RSU lots alike.
  accountPricePerShare: Tracked<number>;
  rsuLots: ParsedRsuLot[];
  esppLots: ParsedEsppLot[];
  sales: { lotKey: string; saleDate: string; shares: number; salePricePerShare: Tracked<number> }[];
  // Priced pre-horizon sale lines (§5.8), chronological sale order. Unpriced residuals stay in residuals[].
  preHorizonSales: { lotKey: string; saleDate: string; shares: number; salePricePerShare: Tracked<number> }[];
  residuals: { kind: "derived-residual" | "unreconciled" | "manual-price"; grantNumber: string; saleDate: string; quantity: number }[];
  realizedGains: { year: number; qualifiedGain: Tracked<number>; capitalGains: Tracked<number>; complete: boolean }[];
  rejected: { view: string; sheet: string; rowNumber: number; reason: string; fileName?: string }[];
  checks: { name: string; expected: number; actual: number; ok: boolean }[];
  conflicts: { subject: string; detail: string }[];
  dropped: EtradeInput["dropped"];
}

// ---------------------------------------------------------------- primitives

type Sheet = XlsxWorkbook["sheets"][number];
interface Row {
  rowNumber: number;
  cells: XlsxCell[];
}

const PLACEHOLDERS = new Set(["", "--", "NA"]);
const MONTH_NUMBERS: Record<string, string> = {
  JAN: "01", FEB: "02", MAR: "03", APR: "04", MAY: "05", JUN: "06",
  JUL: "07", AUG: "08", SEP: "09", OCT: "10", NOV: "11", DEC: "12",
};
const US_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const ABSOLUTE_DATE = /^(\d{2})-([A-Z]{3})-(\d{4})$/;
const DECIMAL = /^-?\d+(\.\d+)?$/;
const EPSILON = 1e-6;
const CENTIME = 0.01;
const FMV_TOLERANCE = 0.01;
const ESPP_PRICE_TOLERANCE = 0.001;
// Documented spellings of a sale event (design §3 l.83 `SELL`, §3 l.85 `Shares sold`), matched case-insensitively.
const SOLD_EVENT_TYPES = new Set(["shares sold", "sold", "sell"]);

function isPlaceholder(cell: XlsxCell): boolean {
  return cell === null || (typeof cell === "string" && PLACEHOLDERS.has(cell.trim().toUpperCase()));
}

// undefined = present but unparseable (the row is rejected); null = placeholder.
function parseDate(cell: XlsxCell): string | null | undefined {
  if (isPlaceholder(cell)) return null;
  if (typeof cell !== "string") return undefined;
  const text = cell.trim();
  const us = US_DATE.exec(text);
  const absolute = ABSOLUTE_DATE.exec(text.toUpperCase());
  let iso = text;
  if (us !== null) iso = `${us[3]}-${us[1]}-${us[2]}`;
  else if (absolute !== null && MONTH_NUMBERS[absolute[2]] !== undefined) {
    iso = `${absolute[3]}-${MONTH_NUMBERS[absolute[2]]}-${absolute[1]}`;
  }
  return isIsoDate(iso) ? iso : undefined;
}

// Money and quantities: plain numbers, or text such as "$187.25" (the placeholders are null, never 0).
function parseNumber(cell: XlsxCell): number | null | undefined {
  if (isPlaceholder(cell)) return null;
  if (typeof cell === "number") return Number.isFinite(cell) ? cell : undefined;
  if (typeof cell !== "string") return undefined;
  const stripped = cell.trim().replace(/^\$/, "").replace(/,/g, "");
  return DECIMAL.test(stripped) ? Number(stripped) : undefined;
}

function textOf(cell: XlsxCell): string | null {
  return isPlaceholder(cell) ? null : String(cell).trim();
}

function normalizeHeader(cell: XlsxCell): string {
  return typeof cell === "string" ? cell.trim().toLowerCase() : "";
}

function sheetNamed(workbook: XlsxWorkbook, name: string): Sheet | undefined {
  return workbook.sheets.find((sheet) => sheet.name.trim().toLowerCase() === name.toLowerCase());
}

// ---------------------------------------------------------------- tables

interface Table {
  sheet: string;
  header: string[];
  columns: Map<string, number[]>;
  rows: Row[];
  // Duplicate headers only: the column chosen per record type (null = ambiguous, no override).
  choice: Map<string, Map<string, number | null>>;
}

// The header row is located, not assumed: the first row whose cells carry every required header wins (§7.3).
function locateTable(sheet: Sheet, required: string[]): Table | null {
  const wanted = required.map((name) => name.toLowerCase());
  for (let index = 0; index < sheet.rows.length; index += 1) {
    const names = new Set(sheet.rows[index].cells.map(normalizeHeader));
    if (wanted.every((name) => names.has(name))) return buildTable(sheet, index);
  }
  return null;
}

function buildTable(sheet: Sheet, headerIndex: number): Table {
  const columns = new Map<string, number[]>();
  sheet.rows[headerIndex].cells.forEach((cell, column) => {
    const name = normalizeHeader(cell);
    if (name === "") return;
    columns.set(name, [...(columns.get(name) ?? []), column]);
  });
  const header = sheet.rows[headerIndex].cells.map((cell) => (typeof cell === "string" ? cell : ""));
  return { sheet: sheet.name, header, columns, rows: sheet.rows.slice(headerIndex + 1), choice: new Map() };
}

// The identity of a file's layout (the key of its column overrides, M3): the sheet and its header row.
export function headerSignature(sheet: string, headers: string[]): string {
  return [sheet, ...headers.map((header) => header.trim().toLowerCase())].join("|");
}

function populatedColumns(table: Table, row: Row, name: string): number[] {
  return (table.columns.get(name) ?? []).filter((column) => !isPlaceholder(row.cells[column] ?? null));
}

// Summary rows are never data (§2 l.70): matched case-insensitively, before any other field is read.
function isSummaryRecord(record: string): boolean {
  return record === "summary" || record === "totals" || record.endsWith("total");
}

function recordOf(table: Table, row: Row): string {
  const columns = populatedColumns(table, row, "record type");
  return (textOf(columns.length === 0 ? null : row.cells[columns[0]]) ?? "").toLowerCase();
}

// Duplicate headers are never read by position (M3): a populated duplicate on one record type is read only
// through the column override, else the field is null and the conflict is reported (resolveDuplicates).
function field(table: Table, row: Row, name: string): XlsxCell {
  const populated = populatedColumns(table, row, name);
  if (populated.length === 0) return null;
  if (populated.length === 1) return row.cells[populated[0]];
  // The choice is per record type and reused for ALL its rows: a row not populating the chosen column reads null and
  // is rejected (fail-closed, visible in rejected[]); resolveDuplicates sets it from the first ambiguous row.
  const chosen = table.choice.get(name)?.get(recordOf(table, row)) ?? null;
  return chosen === null ? null : row.cells[chosen];
}

interface Context {
  rejected: EtradeImportResult["rejected"];
  conflicts: EtradeImportResult["conflicts"];
  checks: EtradeImportResult["checks"];
  overrides: Record<string, string>;
  // Header-pass collector (§3 D): when present, resolveDuplicates records the leftmost-common-column proposal.
  proposals?: Record<string, string>;
  // The admitted file of the parse currently running, when it has one: stamped on its rejected[] entries.
  file?: string;
}

function reject(ctx: Context, view: string, sheet: string, rowNumber: number, reason: string): void {
  const entry: EtradeImportResult["rejected"][number] = { view, sheet, rowNumber, reason };
  if (ctx.file !== undefined) entry.fileName = ctx.file;
  ctx.rejected.push(entry);
}

function check(ctx: Context, name: string, expected: number, actual: number, tolerance: number): boolean {
  const ok = Math.abs(expected - actual) <= tolerance;
  ctx.checks.push({ name, expected, actual, ok });
  return ok;
}

// Column letters ("A", "AB") to a 0-based index; -1 when the text is not a column.
function columnIndexOf(letters: string): number {
  if (!/^[A-Z]+$/i.test(letters)) return -1;
  return [...letters.toUpperCase()].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

// The override names one of the populated duplicates, or the choice is null (ambiguous, M3).
function overrideFor(ctx: Context, signature: string, name: string, populated: number[]): number | null {
  const letters = ctx.overrides[`${signature}::${name}`];
  if (letters === undefined) return null;
  const column = columnIndexOf(letters);
  return populated.includes(column) ? column : null;
}

// A header that appears twice with both columns populated on one record type: an override names the column
// or the field stays ambiguous and the conflict is reported.
function resolveDuplicates(table: Table, ctx: Context): void {
  const signature = headerSignature(table.sheet, table.header);
  for (const [name, columns] of table.columns) {
    if (columns.length < 2) continue;
    const choice = new Map<string, number | null>();
    for (const row of table.rows) {
      const populated = populatedColumns(table, row, name);
      const record = recordOf(table, row);
      if (populated.length < 2 || choice.has(record)) continue;
      const picked = overrideFor(ctx, signature, name, populated);
      choice.set(record, picked);
      if (picked === null) {
        ctx.conflicts.push({ subject: `${table.sheet}!${name}`, detail: `record "${record}": two columns populated and no column override (M3)` });
      }
    }
    if (ctx.proposals !== undefined) {
      // §3 D step 2: a column populated in EVERY ambiguous record wins; a single-populated record is outside the rule.
      let common = new Set<number>();
      let seenAmbiguous = false;
      for (const row of table.rows) {
        const populated = populatedColumns(table, row, name);
        if (populated.length < 2) continue;
        if (!seenAmbiguous) common = new Set(populated);
        else for (const column of [...common]) if (!populated.includes(column)) common.delete(column);
        seenAmbiguous = true;
      }
      if (seenAmbiguous && common.size > 0) {
        // Letter conversion mirrors recognise.columnLetter; importing recognise here would create a module cycle.
        const column = Math.min(...common);
        let letters = "";
        for (let rest = column + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
          letters = String.fromCharCode(65 + (rest - 1) % 26) + letters;
        }
        // holdingStatus/byStatus share this key when sheet and headers match: the last resolveDuplicates run wins,
        // and overrideFor is fail-closed if that letter is not populated in the other workbook.
        ctx.proposals[`${signature}::${name}`] = letters;
      }
    }
    table.choice.set(name, choice);
  }
}

// Opens a sheet for a view: a missing sheet or header rejects the view, naming what is missing.
function openTable(ctx: Context, view: string, workbook: XlsxWorkbook, sheetName: string | null, required: string[]): Table | null {
  const sheet = sheetName === null ? workbook.sheets[0] : sheetNamed(workbook, sheetName);
  const label = sheetName ?? "(first sheet)";
  if (sheet === undefined) {
    reject(ctx, view, label, 0, `sheet ${label} not found`);
    return null;
  }
  const table = locateTable(sheet, required);
  if (table === null) {
    reject(ctx, view, sheet.name, 0, `no header row carries: ${required.join(", ")}`);
    return null;
  }
  resolveDuplicates(table, ctx);
  return table;
}

// ---------------------------------------------------------------- G&L (sales, price source for ESPP and RSU)

export const GL_HEADERS = [
  "record type", "plan type", "quantity", "date sold", "proceeds per share", "grant number", "vest date", "vest date fmv",
  "purchase date", "purchase price", "adjusted cost basis per share", "purchase date fair mkt. value",
];

interface GlSale {
  gain: number | null;
  plan: "RS" | "ESPP";
  grant: string | null;
  vestDate: string | null;
  purchaseDate: string | null;
  saleDate: string;
  shares: number;
  price: number;
  vestFmv: number | null;
  purchasePrice: number | null;
  adjustedCost: number | null;
  purchaseFmv: number | null;
  grantDateFmv: number | null;
  rowNumber: number;
}

interface StcLine {
  purchaseDate: string;
  shares: number;
}

interface GlSummary {
  quantity: number | null;
  gain: number | null;
}

interface GlView {
  sales: GlSale[];
  stc: StcLine[];
  summary: GlSummary | null;
}

function positive(value: number | null | undefined): value is number {
  return typeof value === "number" && value > 0;
}

// Cross-kind rule (W3): a G&L column is read only on rows of its own Plan Type.
function glRsFields(table: Table, row: Row): Pick<GlSale, "grant" | "vestDate" | "vestFmv"> | null {
  const grant = textOf(field(table, row, "grant number"));
  const vestDate = parseDate(field(table, row, "vest date"));
  const vestFmv = parseNumber(field(table, row, "vest date fmv"));
  if (grant === null || vestDate === null || vestDate === undefined || vestFmv === undefined) return null;
  return { grant, vestDate, vestFmv };
}

function glEsppFields(table: Table, row: Row): Pick<GlSale, "purchaseDate" | "purchasePrice" | "adjustedCost" | "purchaseFmv" | "grantDateFmv"> | null {
  const purchaseDate = parseDate(field(table, row, "purchase date"));
  const purchasePrice = parseNumber(field(table, row, "purchase price"));
  const adjustedCost = parseNumber(field(table, row, "adjusted cost basis per share"));
  const purchaseFmv = parseNumber(field(table, row, "purchase date fair mkt. value"));
  const grantDateFmv = parseNumber(field(table, row, "grant date fmv"));
  const valid = [purchasePrice, adjustedCost, purchaseFmv, grantDateFmv].every((value) => value !== undefined);
  if (!valid || purchaseDate === undefined || purchaseDate === null) return null;
  return { purchaseDate, purchasePrice: purchasePrice ?? null, adjustedCost: adjustedCost ?? null, purchaseFmv: purchaseFmv ?? null, grantDateFmv: grantDateFmv ?? null };
}

function glRow(table: Table, row: Row, ctx: Context): GlSale | StcLine | null {
  const plan = (textOf(field(table, row, "plan type")) ?? "").toUpperCase();
  if (plan !== "RS" && plan !== "ESPP") {
    if (field(table, row, "date sold") !== null && field(table, row, "quantity") !== null) {
      reject(ctx, "gl", table.sheet, row.rowNumber, `sale row with an unusable Plan Type "${plan}"`);
    }
    return null;
  }
  const record = recordOf(table, row);
  if (record === "espp stc") return glStcRow(table, row, ctx);
  const saleDate = parseDate(field(table, row, "date sold"));
  const shares = parseNumber(field(table, row, "quantity"));
  const price = parseNumber(field(table, row, "proceeds per share"));
  if (saleDate === undefined || saleDate === null || !positive(shares) || typeof price !== "number" || price < 0) {
    reject(ctx, "gl", table.sheet, row.rowNumber, "sale row without a valid date, quantity or price");
    return null;
  }
  const kind = plan === "RS" ? glRsFields(table, row) : glEsppFields(table, row);
  if (kind === null) {
    reject(ctx, "gl", table.sheet, row.rowNumber, "sale row with an unparseable lot field");
    return null;
  }
  // Check-only field: an unparseable gain is null and only skips the gain control, the sale survives.
  const gain = parseNumber(field(table, row, "ordinary income recognized")) ?? null;
  const base = { plan: plan as "RS" | "ESPP", saleDate, shares, price, gain, rowNumber: row.rowNumber, grant: null, vestDate: null, purchaseDate: null, vestFmv: null, purchasePrice: null, adjustedCost: null, purchaseFmv: null, grantDateFmv: null };
  return { ...base, ...kind };
}

function glSummaryOf(table: Table, row: Row): GlSummary {
  const quantity = parseNumber(field(table, row, "quantity"));
  const gain = parseNumber(field(table, row, "ordinary income recognized"));
  return { quantity: quantity ?? null, gain: gain ?? null };
}

function glStcRow(table: Table, row: Row, ctx: Context): StcLine | null {
  const purchaseDate = parseDate(field(table, row, "purchase date"));
  const shares = parseNumber(field(table, row, "quantity"));
  if (purchaseDate === undefined || purchaseDate === null || !positive(shares)) {
    reject(ctx, "gl", table.sheet, row.rowNumber, "sell-to-cover row without a valid purchase date or quantity");
    return null;
  }
  return { purchaseDate, shares };
}

function parseGlView(workbook: XlsxWorkbook | undefined, ctx: Context, file?: string): GlView {
  const local = file === undefined ? ctx : { ...ctx, file };
  const empty: GlView = { sales: [], stc: [], summary: null };
  if (workbook === undefined) {
    reject(local, "gl", "", 0, "G&L file not provided");
    return empty;
  }
  const table = openSheet(local, "gl", workbook);
  if (table === null) return empty;
  const view: GlView = { sales: [], stc: [], summary: null };
  for (const row of table.rows) {
    const record = recordOf(table, row);
    if (isSummaryRecord(record)) {
      if (record === "summary") view.summary = glSummaryOf(table, row);
      continue;
    }
    const parsed = glRow(table, row, local);
    if (parsed === null) continue;
    if ("plan" in parsed) view.sales.push(parsed);
    else view.stc.push(parsed);
  }
  return view;
}

// ---------------------------------------------------------------- BenefitHistory (ESPP purchases, RSU grants and tranches, events)

export const ESPP_HEADERS = ["record type", "purchase date", "purchase price", "purchased qty.", "purchase date fmv"];
export const RS_HEADERS = ["record type", "grant number", "grant date", "vest date", "granted qty."];

interface Purchase {
  purchaseDate: string;
  price: number;
  shares: number;
  fmv: number | null;
  taxCollection: number;
  grantDateFmv: number | null;
  contribution: string | null;
  rowNumber: number;
}

interface Tranche {
  grant: string;
  vestDate: string;
  quantity: number;
  rowNumber: number;
}

interface GrantRow {
  grant: string;
  grantDate: string | null;
  granted: number;
}

interface EventSale {
  grant: string | null;
  date: string;
  shares: number;
}

interface Withholding {
  grant: string;
  vestDate: string;
  gain: number;
}

interface BenefitView {
  purchases: Purchase[];
  esppEvents: EventSale[];
  grants: GrantRow[];
  tranches: Tranche[];
  rsEvents: EventSale[];
  withholdings: Withholding[];
}

function emptyBenefitView(): BenefitView {
  return { purchases: [], esppEvents: [], grants: [], tranches: [], rsEvents: [], withholdings: [] };
}

function withholdingRow(table: Table, row: Row, ctx: Context): Withholding | null {
  const grant = textOf(field(table, row, "grant number"));
  const vestDate = parseDate(field(table, row, "vest date"));
  const gain = parseNumber(field(table, row, "taxable gain"));
  if (grant === null || typeof vestDate !== "string" || typeof gain !== "number") {
    reject(ctx, "benefit", table.sheet, row.rowNumber, "tax withholding row without a valid grant, vest date or taxable gain");
    return null;
  }
  return { grant, vestDate, gain };
}

function purchaseRow(table: Table, row: Row, ctx: Context): Purchase | null {
  const purchaseDate = parseDate(field(table, row, "purchase date"));
  const price = parseNumber(field(table, row, "purchase price"));
  const shares = parseNumber(field(table, row, "purchased qty."));
  const fmv = parseNumber(field(table, row, "purchase date fmv"));
  const taxCollection = parseNumber(field(table, row, "tax collection shares"));
  const grantDateFmv = parseNumber(field(table, row, "grant date fmv"));
  const valid = purchaseDate !== undefined && purchaseDate !== null && typeof price === "number" && positive(shares) && fmv !== undefined && taxCollection !== undefined && grantDateFmv !== undefined;
  if (!valid) {
    reject(ctx, "benefit", table.sheet, row.rowNumber, "purchase row without a valid date, price or quantity");
    return null;
  }
  return {
    purchaseDate, price, shares, fmv, taxCollection: taxCollection ?? 0, grantDateFmv,
    contribution: textOf(field(table, row, "contribution source")), rowNumber: row.rowNumber,
  };
}

function eventRow(table: Table, row: Row, ctx: Context): EventSale | null {
  const eventType = (textOf(field(table, row, "event type")) ?? "").toLowerCase();
  if (!SOLD_EVENT_TYPES.has(eventType)) return null;
  const date = parseDate(field(table, row, "date"));
  const shares = parseNumber(field(table, row, "qty. or amount"));
  if (date === undefined || date === null || !positive(shares)) {
    reject(ctx, "benefit", table.sheet, row.rowNumber, "sold event without a valid date or quantity");
    return null;
  }
  return { grant: textOf(field(table, row, "grant number")), date, shares };
}

function parseEsppSheet(workbook: XlsxWorkbook, ctx: Context, view: BenefitView): void {
  const table = openSheet(ctx, "espp", workbook);
  if (table === null) return;
  for (const row of table.rows) {
    const record = recordOf(table, row);
    if (record === "purchase") {
      const purchase = purchaseRow(table, row, ctx);
      if (purchase !== null) view.purchases.push(purchase);
    } else if (record === "event") {
      const event = eventRow(table, row, ctx);
      if (event !== null) view.esppEvents.push(event);
    }
  }
}

function trancheRow(table: Table, row: Row, ctx: Context): Tranche | null {
  const grant = textOf(field(table, row, "grant number"));
  const vestDate = parseDate(field(table, row, "vest date"));
  const quantity = parseNumber(field(table, row, "granted qty."));
  if (grant === null || vestDate === undefined || vestDate === null || !positive(quantity)) {
    reject(ctx, "benefit", table.sheet, row.rowNumber, "vest schedule row without a grant, vest date or quantity");
    return null;
  }
  return { grant, vestDate, quantity, rowNumber: row.rowNumber };
}

function grantRow(table: Table, row: Row, ctx: Context): GrantRow | null {
  const grant = textOf(field(table, row, "grant number"));
  const grantDate = parseDate(field(table, row, "grant date"));
  const granted = parseNumber(field(table, row, "granted qty."));
  if (grant === null || grantDate === undefined || typeof granted !== "number") {
    reject(ctx, "benefit", table.sheet, row.rowNumber, "grant row without a valid grant number, date or quantity");
    return null;
  }
  return { grant, grantDate, granted };
}

function parseRestrictedSheet(workbook: XlsxWorkbook, ctx: Context, view: BenefitView): void {
  const table = openSheet(ctx, "rs", workbook);
  if (table === null) return;
  for (const row of table.rows) {
    const record = recordOf(table, row);
    if (record === "grant") {
      const grant = grantRow(table, row, ctx);
      if (grant !== null) view.grants.push(grant);
    } else if (record === "vest schedule") {
      const tranche = trancheRow(table, row, ctx);
      if (tranche !== null) view.tranches.push(tranche);
    } else if (record === "event") {
      const event = eventRow(table, row, ctx);
      if (event !== null) view.rsEvents.push(event);
    } else if (record === "tax withholding") {
      const withholding = withholdingRow(table, row, ctx);
      if (withholding !== null) view.withholdings.push(withholding);
    }
  }
}

function parseBenefitView(workbook: XlsxWorkbook | undefined, ctx: Context, file?: string): BenefitView {
  const local = file === undefined ? ctx : { ...ctx, file };
  const view = emptyBenefitView();
  if (workbook === undefined) {
    reject(local, "benefit", "", 0, "BenefitHistory file not provided");
    return view;
  }
  parseEsppSheet(workbook, local, view);
  parseRestrictedSheet(workbook, local, view);
  view.purchases = keepFirst(view.purchases, (purchase) => esppKey(purchase.purchaseDate), local, "ESPP");
  view.tranches = keepFirst(view.tranches, (tranche) => trancheKey(tranche.grant, tranche.vestDate), local, "Restricted Stock");
  return view;
}

// A second row with a key already taken is refused, never merged or overwritten (§2 l.64).
function keepFirst<T extends { rowNumber: number }>(items: T[], keyOf: (item: T) => string, ctx: Context, sheet: string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = keyOf(item);
    if (!seen.has(key)) {
      seen.add(key);
      return true;
    }
    ctx.conflicts.push({ subject: key, detail: `duplicate key at row ${item.rowNumber}: the second row is refused` });
    reject(ctx, "benefit", sheet, item.rowNumber, "duplicate key: second row refused");
    return false;
  });
}

// ---------------------------------------------------------------- holdings (Blocked, Unvested) and the cross-check

export const BLOCKED_HEADERS = ["record type", "grant number", "vest date", "release date", "first sellable date", "transferable date", "blocked qty.", "est. market value"];
export const UNVESTED_HEADERS = ["record type", "grant number", "vest date", "unvested qty.", "est. market value", "market value at release"];
export const BENEFIT_TYPE_HEADERS = ["record type", "grant number", "granted qty."];

// The six table openings (§3 D l.160): ONE list for the parsers and the header-only proposal pass. Each entry carries
// its view label, sheet name, header set, workbook slots and file-stamping slot, so neither side has a second source
// of truth for where a table lives or which admitted file read it. The holding pair shares both sheet openings.
type WorkbookSlot = "gl" | "benefit" | "holdingStatus" | "byStatus" | "holdingBenefitType";
type FileNameSlot = "glFileName" | "benefitFileName" | "holdingStatusFileName" | "byStatusFileName" | "holdingBenefitTypeFileName";
interface TableOpening {
  view: string;
  sheet: string | null;
  headers: string[];
  slots: { workbook: WorkbookSlot; fileName: FileNameSlot }[];
}
type OpeningKey = "gl" | "espp" | "rs" | "blocked" | "unvested" | "benefitType";
const TABLE_OPENINGS: Record<OpeningKey, TableOpening> = {
  gl: { view: "gl", sheet: null, headers: GL_HEADERS, slots: [{ workbook: "gl", fileName: "glFileName" }] },
  espp: { view: "benefit", sheet: "ESPP", headers: ESPP_HEADERS, slots: [{ workbook: "benefit", fileName: "benefitFileName" }] },
  rs: { view: "benefit", sheet: "Restricted Stock", headers: RS_HEADERS, slots: [{ workbook: "benefit", fileName: "benefitFileName" }] },
  blocked: {
    view: "holding", sheet: "Blocked", headers: BLOCKED_HEADERS,
    slots: [{ workbook: "holdingStatus", fileName: "holdingStatusFileName" }, { workbook: "byStatus", fileName: "byStatusFileName" }],
  },
  unvested: {
    view: "holding", sheet: "Unvested", headers: UNVESTED_HEADERS,
    slots: [{ workbook: "holdingStatus", fileName: "holdingStatusFileName" }, { workbook: "byStatus", fileName: "byStatusFileName" }],
  },
  benefitType: { view: "holdingBenefitType", sheet: "Restricted Stock", headers: BENEFIT_TYPE_HEADERS, slots: [{ workbook: "holdingBenefitType", fileName: "holdingBenefitTypeFileName" }] },
};

// Parser side of the shared list: the caller keeps its own Context (and file stamp); only the table location comes
// from TABLE_OPENINGS. Function declarations are hoisted, so the earlier parsers can use it.
function openSheet(ctx: Context, key: OpeningKey, workbook: XlsxWorkbook): Table | null {
  const opening = TABLE_OPENINGS[key];
  return openTable(ctx, opening.view, workbook, opening.sheet, opening.headers);
}

interface BlockedRow {
  grant: string;
  vestDate: string;
  blocked: number;
  marketValue: number | null;
  firstSellable: string | null;
}

interface UnvestedGrant {
  grant: string;
  marketValue: number | null;
  unvested: number;
}

interface UnvestedTranche {
  grant: string;
  vestDate: string;
  unvested: number;
  marketValueAtRelease: number | null;
}

interface HoldingView {
  blocked: BlockedRow[];
  blockedTotal: number | null;
  unvestedTotal: number | null;
  grants: UnvestedGrant[];
  tranches: UnvestedTranche[];
}

function blockedRow(table: Table, row: Row): BlockedRow | null {
  const grant = textOf(field(table, row, "grant number"));
  const vestDate = parseDate(field(table, row, "vest date"));
  const blocked = parseNumber(field(table, row, "blocked qty."));
  const marketValue = parseNumber(field(table, row, "est. market value"));
  const release = parseDate(field(table, row, "release date"));
  const firstSellable = parseDate(field(table, row, "first sellable date"));
  const transferable = parseDate(field(table, row, "transferable date"));
  const valid = grant !== null && typeof vestDate === "string" && typeof blocked === "number" && marketValue !== undefined && release !== undefined && firstSellable !== undefined && transferable !== undefined;
  if (!valid) return null;
  return { grant, vestDate, blocked, marketValue: marketValue ?? null, firstSellable };
}

function parseBlockedSheet(workbook: XlsxWorkbook, ctx: Context, view: HoldingView): void {
  const table = openSheet(ctx, "blocked", workbook);
  if (table === null) return;
  for (const row of table.rows) {
    const record = recordOf(table, row);
    if (record === "overall total") {
      view.blockedTotal = parseNumber(field(table, row, "est. market value")) ?? null;
    } else if (record === "unexercisedgrant") {
      const parsed = blockedRow(table, row);
      if (parsed === null) reject(ctx, "holding", table.sheet, row.rowNumber, "blocked row without a valid grant, date or quantity");
      else view.blocked.push(parsed);
    }
  }
}

function unvestedGrantRow(table: Table, row: Row, ctx: Context): UnvestedGrant | null {
  const grant = textOf(field(table, row, "grant number"));
  const marketValue = parseNumber(field(table, row, "est. market value"));
  const unvested = parseNumber(field(table, row, "unvested qty."));
  if (grant === null || marketValue === undefined || typeof unvested !== "number") {
    reject(ctx, "holding", table.sheet, row.rowNumber, "grant row without a valid grant number, value or unvested quantity");
    return null;
  }
  return { grant, marketValue: marketValue ?? null, unvested };
}

function unvestedTrancheRow(table: Table, row: Row, ctx: Context): UnvestedTranche | null {
  const grant = textOf(field(table, row, "grant number"));
  const vestDate = parseDate(field(table, row, "vest date"));
  const unvested = parseNumber(field(table, row, "unvested qty."));
  const release = parseNumber(field(table, row, "market value at release"));
  if (grant === null || typeof vestDate !== "string" || typeof unvested !== "number" || release === undefined) {
    reject(ctx, "holding", table.sheet, row.rowNumber, "vest schedule row without a valid grant, vest date or unvested quantity");
    return null;
  }
  return { grant, vestDate, unvested, marketValueAtRelease: release ?? null };
}

function parseUnvestedSheet(workbook: XlsxWorkbook, ctx: Context, view: HoldingView): void {
  const table = openSheet(ctx, "unvested", workbook);
  if (table === null) return;
  for (const row of table.rows) {
    const record = recordOf(table, row);
    if (record === "overall total") {
      view.unvestedTotal = parseNumber(field(table, row, "est. market value")) ?? null;
    } else if (record === "grant") {
      const parsed = unvestedGrantRow(table, row, ctx);
      if (parsed !== null) view.grants.push(parsed);
    } else if (record === "vest schedule") {
      const parsed = unvestedTrancheRow(table, row, ctx);
      if (parsed !== null) view.tranches.push(parsed);
    }
  }
}

function parseHoldingView(workbook: XlsxWorkbook | undefined, ctx: Context, file?: string): HoldingView | null {
  if (workbook === undefined) return null;
  const local = file === undefined ? ctx : { ...ctx, file };
  const view: HoldingView = { blocked: [], blockedTotal: null, unvestedTotal: null, grants: [], tranches: [] };
  parseBlockedSheet(workbook, local, view);
  parseUnvestedSheet(workbook, local, view);
  return view;
}

// The cross-check family: quantities only, never a price (R2-B1). Grant granted quantities are compared.
function parseBenefitTypeGrants(workbook: XlsxWorkbook | undefined, ctx: Context, file?: string): GrantRow[] {
  if (workbook === undefined) return [];
  const local = file === undefined ? ctx : { ...ctx, file };
  const table = openSheet(local, "benefitType", workbook);
  if (table === null) return [];
  const grants: GrantRow[] = [];
  for (const row of table.rows) {
    if (recordOf(table, row) !== "grant") continue;
    const grant = textOf(field(table, row, "grant number"));
    const granted = parseNumber(field(table, row, "granted qty."));
    if (grant === null || typeof granted !== "number") {
      reject(local, "holdingBenefitType", table.sheet, row.rowNumber, "grant row without a valid grant number or granted quantity");
      continue;
    }
    grants.push({ grant, grantDate: null, granted });
  }
  return grants;
}

// ---------------------------------------------------------------- snapshot and price (§5.3, §5.4)

// The holdings content only: grants with unvested shares. The price is an attribute, not part of it (R2-B1).
// Snapshot identities of the holding views present in the input (§5.4), in the order holdingStatus, byStatus.
export function holdingIdentities(input: Pick<EtradeInput, "holdingStatus" | "byStatus" | "columnOverrides" | "holdingStatusFileName" | "byStatusFileName">): string[] {
  const ctx: Context = { rejected: [], conflicts: [], checks: [], overrides: input.columnOverrides };
  return [parseHoldingView(input.holdingStatus, ctx, input.holdingStatusFileName), parseHoldingView(input.byStatus, ctx, input.byStatusFileName)]
    .filter((view): view is HoldingView => view !== null)
    .map(holdingSignature);
}

function holdingSignature(view: HoldingView): string {
  return view.grants
    .filter((grant) => grant.unvested > 0)
    .map((grant) => `${grant.grant}|${grant.unvested}`)
    .sort()
    .join(";");
}

function unvestedOf(view: HoldingView): Map<string, number> {
  return new Map(view.grants.map((grant) => [grant.grant, grant.unvested]));
}

// §5.4: the chosen snapshot is the holding view whose identity equals input.snapshot. No match rejects both
// views. The other view is never merged: its per-grant differences are reported.
function chooseHolding(input: EtradeInput, ctx: Context): HoldingView | null {
  const candidates = [parseHoldingView(input.holdingStatus, ctx, input.holdingStatusFileName), parseHoldingView(input.byStatus, ctx, input.byStatusFileName)]
    .filter((view): view is HoldingView => view !== null)
    .map((view) => ({ identity: holdingSignature(view), view }));
  const chosen = candidates.find((candidate) => candidate.identity === input.snapshot);
  if (chosen === undefined) {
    if (candidates.length > 0) {
      const expected = candidates.map((candidate) => `"${candidate.identity}"`).join(" or ");
      const detail = `"${input.snapshot}" matches no holding view; expected ${expected}`;
      ctx.conflicts.push({ subject: "snapshot", detail });
      reject(ctx, "holding", "holdingStatus, byStatus", 0, detail);
    }
    return null;
  }
  for (const candidate of candidates) {
    if (candidate.identity !== chosen.identity) reportGrantDifferences(chosen.view, candidate.view, ctx);
  }
  return chosen.view;
}

function reportGrantDifferences(chosen: HoldingView, other: HoldingView, ctx: Context): void {
  const left = unvestedOf(chosen);
  const right = unvestedOf(other);
  for (const grant of new Set([...left.keys(), ...right.keys()])) {
    if ((left.get(grant) ?? 0) !== (right.get(grant) ?? 0)) {
      ctx.conflicts.push({ subject: `snapshot grant ${grant}`, detail: `unvested ${left.get(grant) ?? 0} (chosen) vs ${right.get(grant) ?? 0} (other)` });
    }
  }
}

function canonicalPrice(view: HoldingView | null, ctx: Context): number | null {
  if (view === null) return null;
  const prices: number[] = [];
  for (const row of view.blocked) {
    if (row.marketValue !== null && row.blocked > 0) prices.push(row.marketValue / row.blocked);
  }
  for (const grant of view.grants) {
    if (grant.marketValue !== null && grant.unvested > 0) prices.push(grant.marketValue / grant.unvested);
  }
  if (prices.length === 0) return null;
  for (const price of prices) {
    if (Math.abs(price - prices[0]) > CENTIME) {
      ctx.conflicts.push({ subject: "snapshot price", detail: `price-capable rows disagree: ${prices[0]} vs ${price}` });
    }
  }
  return prices[0];
}

function checkBlockedTotal(view: HoldingView | null, ctx: Context): void {
  if (view === null || view.blockedTotal === null) return;
  const sum = view.blocked.reduce((total, row) => total + (row.marketValue ?? 0), 0);
  check(ctx, "blocked overall total", view.blockedTotal, sum, CENTIME);
}

function checkUnvestedTotal(view: HoldingView | null, ctx: Context): void {
  if (view === null || view.unvestedTotal === null) return;
  const sum = view.grants.reduce((total, grant) => total + (grant.marketValue ?? 0), 0);
  check(ctx, "unvested overall total", view.unvestedTotal, sum, CENTIME);
}

// §5.6: the G&L Summary row carries the quantity and the gain of all the Sell rows.
function checkGlSummary(gl: GlView, ctx: Context): void {
  if (gl.summary === null) return;
  if (gl.summary.quantity !== null) {
    check(ctx, "G&L summary quantity", gl.summary.quantity, gl.sales.reduce((total, sale) => total + sale.shares, 0), EPSILON);
  }
  const gains = gl.sales.map((sale) => sale.gain);
  if (gl.summary.gain !== null && gains.every((gain): gain is number => gain !== null)) {
    check(ctx, "G&L summary gain", gl.summary.gain, gains.reduce((total, gain) => total + gain, 0), CENTIME);
  }
}

// §5.6 (W10): every tranche stays within its quantity; the integer-sum control runs only when every line is integral.
function checkTranches(tranches: Tranche[], lines: SaleLine[], ctx: Context): void {
  for (const tranche of tranches) {
    const key = trancheKey(tranche.grant, tranche.vestDate);
    const own = lines.filter((line) => line.lotKey === key);
    const sold = own.reduce((total, line) => total + line.shares, 0);
    ctx.checks.push({ name: `tranche ${key} within quantity`, expected: tranche.quantity, actual: sold, ok: sold <= tranche.quantity + EPSILON });
    if (own.length > 0 && own.every((line) => Number.isInteger(line.shares))) {
      check(ctx, `tranche ${key} integer sum`, Math.round(sold), sold, EPSILON);
    }
  }
}

function checkGrantTotals(bh: BenefitView, crossGrants: GrantRow[], ctx: Context): void {
  for (const grant of bh.grants) {
    const tranches = bh.tranches.filter((tranche) => tranche.grant === grant.grant);
    if (tranches.length === 0) continue;
    const sum = tranches.reduce((total, tranche) => total + tranche.quantity, 0);
    check(ctx, `grant ${grant.grant} tranches`, grant.granted, sum, EPSILON);
    const cross = crossGrants.find((row) => row.grant === grant.grant);
    if (cross !== undefined) check(ctx, `grant ${grant.grant} benefit-type cross-check`, grant.granted, cross.granted, EPSILON);
  }
}

// ---------------------------------------------------------------- lots (§7.2)

const trancheKey = (grant: string, vestDate: string): string => `${grant}:${vestDate}`;
const esppKey = (purchaseDate: string): string => `ESPP:${purchaseDate}`;

function priceTracked(value: number | null): Tracked<number> {
  if (value === null) return { value: null, proposal: null, status: "manual-required", source: "no price-capable row in the snapshot (§5.3)" };
  return { value, proposal: null, status: "derived", source: "Blocked / Unvested: Est. Market Value ÷ quantity (§5.3)" };
}

// First Sellable Date only: Release Date equals the vest date on every still-blocked row of the real exports, so it
// carries no sellable information. A blank cell yields no mapper value and the assembler's per-kind default applies.
function sellableOf(tranche: Tranche, holding: HoldingView | null): Tracked<string> {
  const row = holding?.blocked.find((blocked) => blocked.grant === tranche.grant && blocked.vestDate === tranche.vestDate);
  const value = row?.firstSellable ?? null;
  if (value === null) return { value: null, proposal: null, status: "manual-required", source: "Blocked!First Sellable Date blank (§5.2): assembler default applies" };
  return { value, proposal: null, status: "imported", source: "Blocked!First Sellable Date" };
}

function vestPriceOf(
  tranche: Tranche,
  row: UnvestedTranche | null,
  unvested: boolean,
  canonical: number | null,
  glVestFmv: Map<string, number>,
  taxable: number | null,
  ctx: Context,
): Tracked<number> {
  if (unvested) return { value: null, proposal: canonical, status: "manual-required", source: "unvested: vest price unknown, proposal = account price (§5.1)" };
  const release = row?.marketValueAtRelease ?? null;
  const fmv = glVestFmv.get(trancheKey(tranche.grant, tranche.vestDate)) ?? null;
  if (release !== null && release > 0) {
    if (fmv !== null && Math.abs(release - fmv) > CENTIME) {
      ctx.conflicts.push({ subject: trancheKey(tranche.grant, tranche.vestDate), detail: `Market Value at Release ${release} vs G&L Vest Date FMV ${fmv}` });
    }
    return { value: release, proposal: null, status: "imported", source: "Unvested!Market Value at Release" };
  }
  if (fmv !== null) return { value: fmv, proposal: null, status: "imported", source: "G&L_Expanded!Vest Date FMV" };
  if (taxable !== null) return { value: taxable, proposal: null, status: "derived", source: "BenefitHistory!Taxable Gain ÷ tranche quantity (§5.1)" };
  return { value: null, proposal: null, status: "manual-required", source: "no vest price source (§5.1)" };
}

// §5.1 priority 3: the tax withholding of the tranche, divided by its quantity.
function taxablePriceOf(bh: BenefitView, tranche: Tranche): number | null {
  const row = bh.withholdings.find((item) => item.grant === tranche.grant && item.vestDate === tranche.vestDate);
  return row === undefined ? null : row.gain / tranche.quantity;
}

function buildRsuLots(bh: BenefitView, holding: HoldingView | null, gl: GlView, canonical: number | null, horizon: string, ctx: Context): Map<string, ParsedRsuLot> {
  const glVestFmv = new Map<string, number>();
  for (const sale of gl.sales) {
    if (sale.plan !== "RS" || sale.vestFmv === null || sale.grant === null || sale.vestDate === null) continue;
    const key = trancheKey(sale.grant, sale.vestDate);
    if (!glVestFmv.has(key)) glVestFmv.set(key, sale.vestFmv);
  }
  const lots = new Map<string, ParsedRsuLot>();
  for (const tranche of bh.tranches) {
    const key = trancheKey(tranche.grant, tranche.vestDate);
    const row = holding?.tranches.find((item) => item.grant === tranche.grant && item.vestDate === tranche.vestDate) ?? null;
    const unvested = row !== null && row.unvested > 0;
    const grant = bh.grants.find((item) => item.grant === tranche.grant);
    lots.set(key, {
      grantNumber: tranche.grant,
      vestDate: tranche.vestDate,
      shares: tranche.quantity,
      soldBeforeHorizon: 0,
      sellableFromDate: sellableOf(tranche, holding),
      vestPricePerShare: vestPriceOf(tranche, row, unvested, canonical, glVestFmv, taxablePriceOf(bh, tranche), ctx),
      grantDate: grant?.grantDate ? { value: grant.grantDate, proposal: null, status: "imported", source: "BenefitHistory!Grant Date" } : { value: null, proposal: null, status: "manual-required", source: "no grant date" },
      currentPricePerShare: priceTracked(canonical),
      isQualified: { value: null, proposal: null, status: "manual-required", source: "not exported (Q1)" },
      status: unvested || (holding === null && tranche.vestDate > horizon) ? "unvested" : "vested",
    });
  }
  return lots;
}

// Precision from G&L when a G&L sale matches the purchase (M5); the BenefitHistory text is the fallback.
function esppPrecision(purchase: Purchase, gl: GlView): GlSale | undefined {
  return gl.sales.find((sale) => sale.plan === "ESPP" && sale.purchaseDate === purchase.purchaseDate && sale.purchasePrice !== null && Math.abs(sale.purchasePrice - purchase.price) <= ESPP_PRICE_TOLERANCE);
}

function esppFmvChecks(purchase: Purchase, precise: GlSale | undefined, ctx: Context): void {
  if (precise === undefined || precise.adjustedCost === null) return;
  if (precise.purchaseFmv !== null) {
    check(ctx, `espp ${purchase.purchaseDate} G&L FMV columns`, precise.adjustedCost, precise.purchaseFmv, FMV_TOLERANCE);
  }
  if (purchase.fmv !== null) check(ctx, `espp ${purchase.purchaseDate} BenefitHistory FMV`, precise.adjustedCost, purchase.fmv, FMV_TOLERANCE);
}

function esppLotOf(purchase: Purchase, precise: GlSale | undefined): ParsedEsppLot {
  const price: Tracked<number> = precise
    ? { value: purchase.price, proposal: null, status: "imported", source: "G&L_Expanded!Purchase Price" }
    : { value: purchase.price, proposal: null, status: "imported", source: "BenefitHistory!Purchase Price (fallback)" };
  const goldFmv = precise?.adjustedCost ?? precise?.purchaseFmv ?? null;
  const goldSource = precise?.adjustedCost === null || precise?.adjustedCost === undefined
    ? "G&L_Expanded!Purchase Date Fair Mkt. Value"
    : "G&L_Expanded!Adjusted Cost Basis Per Share";
  const marketValue: Tracked<number> = goldFmv !== null
    ? { value: goldFmv, proposal: null, status: "imported", source: goldSource }
    : purchase.fmv !== null
      ? { value: purchase.fmv, proposal: null, status: "imported", source: "BenefitHistory!Purchase Date FMV (fallback)" }
      : { value: null, proposal: null, status: "manual-required", source: "no market value at purchase" };
  const offering = purchase.grantDateFmv ?? precise?.grantDateFmv ?? null;
  const payroll = purchase.contribution?.toLowerCase() === "employee contribution";
  return {
    purchaseDate: purchase.purchaseDate,
    shares: purchase.shares,
    soldBeforeHorizon: 0,
    sellableFromDate: { value: null, proposal: null, status: "manual-required", source: "no sellable date for ESPP (§5.2)" },
    purchasePricePerShare: price,
    marketValueAtPurchasePerShare: marketValue,
    offeringStartFmv: offering === null
      ? { value: null, proposal: null, status: "manual-optional", source: "no offering-start FMV" }
      : { value: offering, proposal: null, status: "imported", source: "BenefitHistory!Grant Date FMV" },
    discountTaxedViaPayroll: payroll
      ? { value: true, proposal: null, status: "derived", source: "BenefitHistory!Contribution Source (Q6)" }
      : { value: null, proposal: true, status: "manual-required", source: "Contribution Source not Employee Contribution (Q6)" },
  };
}

function buildEsppLots(bh: BenefitView, gl: GlView, ctx: Context): Map<string, ParsedEsppLot> {
  const lots = new Map<string, ParsedEsppLot>();
  for (const purchase of bh.purchases) {
    const precise = esppPrecision(purchase, gl);
    esppFmvChecks(purchase, precise, ctx);
    lots.set(esppKey(purchase.purchaseDate), esppLotOf(purchase, precise));
  }
  return lots;
}

// ---------------------------------------------------------------- sales, groups and residuals (§4, §5.6, §5.7)

interface SaleLine {
  lotKey: string;
  grant: string | null;
  saleDate: string;
  shares: number;
  price: number | null;
}

type Residual = EtradeImportResult["residuals"][number];

function sumBy<T>(items: T[], keyOf: (item: T) => string, valueOf: (item: T) => number): Map<string, number> {
  const sums = new Map<string, number>();
  for (const item of items) {
    const key = keyOf(item);
    sums.set(key, (sums.get(key) ?? 0) + valueOf(item));
  }
  return sums;
}

function glSaleLines(gl: GlView, bh: BenefitView, ctx: Context): SaleLine[] {
  const trancheKeys = new Set(bh.tranches.map((tranche) => trancheKey(tranche.grant, tranche.vestDate)));
  const lines: SaleLine[] = [];
  for (const sale of gl.sales) {
    const line = sale.plan === "RS" ? rsLine(sale, trancheKeys) : esppLine(sale, bh.purchases);
    if (line === null) reject(ctx, "gl", "", sale.rowNumber, `no ${sale.plan} lot matches this sale`);
    else lines.push(line);
  }
  return lines;
}

function rsLine(sale: GlSale, trancheKeys: Set<string>): SaleLine | null {
  const key = trancheKey(sale.grant ?? "", sale.vestDate ?? "");
  if (!trancheKeys.has(key)) return null;
  return { lotKey: key, grant: sale.grant, saleDate: sale.saleDate, shares: sale.shares, price: sale.price };
}

function esppLine(sale: GlSale, purchases: Purchase[]): SaleLine | null {
  const purchase = purchases.find((item) => item.purchaseDate === sale.purchaseDate && sale.purchasePrice !== null && Math.abs(item.price - sale.purchasePrice) <= ESPP_PRICE_TOLERANCE);
  if (purchase === undefined) return null;
  return { lotKey: esppKey(purchase.purchaseDate), grant: null, saleDate: sale.saleDate, shares: sale.shares, price: sale.price };
}

// An RSU event group without a G&L group is a residual: assigned to a tranche only when unique (§5.7).
function assignResidual(grant: string, date: string, quantity: number, tranches: Map<string, { grant: string; remaining: number }>, horizon: string, lines: SaleLine[], residuals: Residual[]): void {
  const candidates = [...tranches.entries()].filter(([, tranche]) => tranche.grant === grant && Math.abs(tranche.remaining - quantity) <= EPSILON);
  if (candidates.length !== 1) {
    residuals.push({ kind: "unreconciled", grantNumber: grant, saleDate: date, quantity });
    return;
  }
  const [key, tranche] = candidates[0];
  tranche.remaining -= quantity;
  lines.push({ lotKey: key, grant, saleDate: date, shares: quantity, price: null });
  residuals.push({ kind: date < horizon ? "derived-residual" : "manual-price", grantNumber: grant, saleDate: date, quantity });
}

function rsResiduals(events: EventSale[], lines: SaleLine[], tranches: Tranche[], horizon: string, ctx: Context): { lines: SaleLine[]; residuals: Residual[] } {
  const remaining = new Map<string, { grant: string; remaining: number }>();
  for (const tranche of tranches) remaining.set(trancheKey(tranche.grant, tranche.vestDate), { grant: tranche.grant, remaining: tranche.quantity });
  for (const line of lines) {
    const tranche = remaining.get(line.lotKey);
    if (tranche !== undefined) tranche.remaining -= line.shares;
  }
  const glGroups = sumBy(lines.filter((line) => line.grant !== null), (line) => `${line.grant}|${line.saleDate}`, (line) => line.shares);
  const eventGroups = sumBy(events, (event) => `${event.grant ?? ""}|${event.date}`, (event) => event.shares);
  const out: SaleLine[] = [];
  const residuals: Residual[] = [];
  for (const [key, quantity] of eventGroups) {
    const [grant, date] = key.split("|");
    const glQuantity = glGroups.get(key);
    if (glQuantity === undefined) {
      assignResidual(grant, date, quantity, remaining, horizon, out, residuals);
      continue;
    }
    if (check(ctx, `RSU sales ${grant} ${date}`, quantity, glQuantity, EPSILON)) continue;
    residuals.push({ kind: "unreconciled", grantNumber: grant, saleDate: date, quantity: quantity - glQuantity });
  }
  return { lines: out, residuals };
}

// ESPP events carry only a date and a quantity: the group is reconciled, never merged into a lot (W4).
function esppResiduals(events: EventSale[], lines: SaleLine[], ctx: Context): Residual[] {
  const glGroups = sumBy(lines, (line) => line.saleDate, (line) => line.shares);
  const out: Residual[] = [];
  for (const [date, quantity] of sumBy(events, (event) => event.date, (event) => event.shares)) {
    const glQuantity = glGroups.get(date) ?? 0;
    if (check(ctx, `ESPP sales ${date}`, quantity, glQuantity, EPSILON)) continue;
    out.push({ kind: "unreconciled", grantNumber: "", saleDate: date, quantity: quantity - glQuantity });
  }
  return out;
}

function checkSellToCover(bh: BenefitView, gl: GlView, ctx: Context): void {
  if (bh.purchases.length === 0 && gl.stc.length === 0) return;
  const expected = bh.purchases.reduce((total, purchase) => total + purchase.taxCollection, 0);
  const actual = gl.stc.reduce((total, line) => total + line.shares, 0);
  check(ctx, "ESPP sell-to-cover", expected, actual, EPSILON);
}

function draftSales(gl: GlView, bh: BenefitView, horizon: string, ctx: Context): { lines: SaleLine[]; residuals: Residual[] } {
  const lines = glSaleLines(gl, bh, ctx);
  const rs = rsResiduals(bh.rsEvents, lines.filter((line) => line.grant !== null), bh.tranches, horizon, ctx);
  const espp = esppResiduals(bh.esppEvents, lines.filter((line) => line.grant === null), ctx);
  return { lines: [...lines, ...rs.lines], residuals: [...rs.residuals, ...espp] };
}

// ---------------------------------------------------------------- settlement: horizon split, rounding, gains (§5.5, §5.9)

interface Realized {
  lotKey: string;
  saleDate: string;
  year: number;
  shares: number;
  price: number | null;
}

function salePriceOf(price: number | null): Tracked<number> {
  if (price === null) return { value: null, proposal: null, status: "manual-required", source: "residual sale without a G&L price (§5.7)" };
  return { value: price, proposal: null, status: "imported", source: "G&L_Expanded!Proceeds Per Share" };
}

// Rounding chain before commit (§5.5): nearest integer, never below 1, soldShares never above shares.
function roundLot(key: string, shares: number, sold: number, ctx: Context): { shares: number; sold: number } | null {
  const rounded = Math.round(shares);
  if (rounded < 1) {
    reject(ctx, "lot", key, 0, `shares ${shares} round below 1`);
    return null;
  }
  const soldRounded = Math.round(sold);
  if (soldRounded > rounded) {
    reject(ctx, "lot", key, 0, `soldShares ${sold} above shares ${shares} after rounding (§5.5)`);
    return null;
  }
  if (rounded !== shares || soldRounded !== sold) {
    ctx.conflicts.push({ subject: key, detail: `rounded: shares ${shares} -> ${rounded}, soldShares ${sold} -> ${soldRounded}` });
  }
  return { shares: rounded, sold: soldRounded };
}

interface Settled {
  rsuLots: ParsedRsuLot[];
  esppLots: ParsedEsppLot[];
  sales: EtradeImportResult["sales"];
  preHorizonSales: EtradeImportResult["preHorizonSales"];
  realized: Realized[];
}

function settleLots(rsu: Map<string, ParsedRsuLot>, espp: Map<string, ParsedEsppLot>, lines: SaleLine[], horizon: string, ctx: Context): Settled {
  const sold = new Map<string, number>();
  const realized: Realized[] = [];
  const pending: EtradeImportResult["sales"] = [];
  for (const line of lines) {
    if (line.saleDate < horizon) {
      sold.set(line.lotKey, (sold.get(line.lotKey) ?? 0) + line.shares);
      realized.push({ lotKey: line.lotKey, saleDate: line.saleDate, year: Number(line.saleDate.slice(0, 4)), shares: line.shares, price: line.price });
    } else {
      pending.push({ lotKey: line.lotKey, saleDate: line.saleDate, shares: line.shares, salePricePerShare: salePriceOf(line.price) });
    }
  }
  const kept = new Set<string>();
  const rsuLots = settleKind(rsu, sold, kept, ctx);
  const esppLots = settleKind(espp, sold, kept, ctx);
  const keptRealized = realized.filter((record) => kept.has(record.lotKey));
  return {
    rsuLots: [...rsuLots],
    esppLots: [...esppLots],
    sales: pending.filter((sale) => kept.has(sale.lotKey)),
    preHorizonSales: keptRealized
      .filter((record) => record.price !== null)
      .sort((left, right) => (left.saleDate < right.saleDate ? -1 : left.saleDate > right.saleDate ? 1 : 0))
      .map((record) => ({ lotKey: record.lotKey, saleDate: record.saleDate, shares: record.shares, salePricePerShare: salePriceOf(record.price) })),
    realized: keptRealized,
  };
}

function settleKind<T extends ParsedRsuLot | ParsedEsppLot>(lots: Map<string, T>, sold: Map<string, number>, kept: Set<string>, ctx: Context): T[] {
  const out: T[] = [];
  for (const [key, lot] of lots) {
    const rounded = roundLot(key, lot.shares, sold.get(key) ?? 0, ctx);
    if (rounded === null) continue;
    kept.add(key);
    lot.shares = rounded.shares;
    lot.soldBeforeHorizon = rounded.sold;
    out.push(lot);
  }
  return out;
}

// One entry per calendar year with a pre-horizon sale. A year with an unpriced sale is incomplete, never a zero (R2-B4).
function realizedGainsOf(records: Realized[], acquisition: Map<string, number | null>): EtradeImportResult["realizedGains"] {
  const years = [...new Set(records.map((record) => record.year))].sort((left, right) => left - right);
  return years.map((year) => {
    const gains = records
      .filter((record) => record.year === year)
      .map((record) => {
        const acquired = acquisition.get(record.lotKey) ?? null;
        return record.price === null || acquired === null ? null : (record.price - acquired) * record.shares;
      });
    const complete = gains.every((gain) => gain !== null);
    const total = gains.reduce<number>((sum, gain) => sum + (gain ?? 0), 0);
    return {
      year,
      qualifiedGain: complete
        ? { value: total, proposal: null, status: "derived", source: "sum of (sale price - acquisition FMV) x shares (§5.9)" }
        : { value: null, proposal: null, status: "manual-required", source: "incomplete year: pre-horizon sale without price (§5.9)" },
      capitalGains: { value: null, proposal: null, status: "manual-required", source: "manual slot, no formula (§5.9, open item c)" },
      complete,
    };
  });
}

function acquisitionOf(rsu: Map<string, ParsedRsuLot>, espp: Map<string, ParsedEsppLot>): Map<string, number | null> {
  const acquisition = new Map<string, number | null>();
  for (const [key, lot] of rsu) acquisition.set(key, lot.vestPricePerShare.value);
  for (const [key, lot] of espp) acquisition.set(key, lot.marketValueAtPurchasePerShare.value);
  return acquisition;
}

function assertHorizon(horizonDate: string): void {
  if (!isIsoDate(horizonDate)) throw new Error(`horizonDate must be an ISO date: ${horizonDate}`);
}

// ---------------------------------------------------------------- entry point

export function mapEtradeWorkbooks(input: EtradeInput): EtradeImportResult {
  assertHorizon(input.horizonDate);
  const ctx: Context = { rejected: [], conflicts: [], checks: [], overrides: input.columnOverrides };
  const gl = parseGlView(input.gl, ctx, input.glFileName);
  const bh = parseBenefitView(input.benefit, ctx, input.benefitFileName);
  const holding = chooseHolding(input, ctx);
  checkGrantTotals(bh, parseBenefitTypeGrants(input.holdingBenefitType, ctx, input.holdingBenefitTypeFileName), ctx);
  checkBlockedTotal(holding, ctx);
  checkUnvestedTotal(holding, ctx);
  checkGlSummary(gl, ctx);
  const canonical = canonicalPrice(holding, ctx);
  const rsu = buildRsuLots(bh, holding, gl, canonical, input.horizonDate, ctx);
  const espp = buildEsppLots(bh, gl, ctx);
  const acquisition = acquisitionOf(rsu, espp);
  checkSellToCover(bh, gl, ctx);
  const drafted = draftSales(gl, bh, input.horizonDate, ctx);
  checkTranches(bh.tranches, drafted.lines, ctx);
  const settled = settleLots(rsu, espp, drafted.lines, input.horizonDate, ctx);
  return {
    horizonStartYear: Number(input.horizonDate.slice(0, 4)),
    accountPricePerShare: priceTracked(canonical),
    rsuLots: settled.rsuLots,
    esppLots: settled.esppLots,
    sales: settled.sales,
    preHorizonSales: settled.preHorizonSales,
    residuals: drafted.residuals,
    realizedGains: realizedGainsOf(settled.realized, acquisition),
    rejected: ctx.rejected,
    checks: ctx.checks,
    conflicts: ctx.conflicts,
    dropped: input.dropped.map((entry) => ({ ...entry })),
  };
}

// Header-only pass next to the entry point (§3 D): the proposals the mapper can read when the user has not chosen.
// It iterates the same TABLE_OPENINGS as the parsers (each holding workbook opened in turn). No lot is parsed and all
// rejections/conflicts of this pass are discarded. Additive: the mapper still reads only its given overrides.
export function proposedDuplicateColumns(input: EtradeInput): Record<string, string> {
  const ctx: Context = { rejected: [], conflicts: [], checks: [], overrides: {}, proposals: {} };
  for (const opening of Object.values(TABLE_OPENINGS)) {
    for (const slot of opening.slots) {
      const workbook = input[slot.workbook];
      if (workbook === undefined) continue;
      const file = input[slot.fileName];
      const local = file === undefined ? ctx : { ...ctx, file };
      openTable(local, opening.view, workbook, opening.sheet, opening.headers);
    }
  }
  const sorted: Record<string, string> = {};
  for (const key of Object.keys(ctx.proposals ?? {}).sort()) sorted[key] = ctx.proposals?.[key] ?? "";
  return sorted;
}
