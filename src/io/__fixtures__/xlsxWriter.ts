// Test helper: builds XLSX bytes in memory, so the reader can be tested without a binary fixture
// (design §9, fixture writer). It writes the zip by hand — the reader is the only consumer.
//
// Every value used in the tests is fabricated; nothing of a real export is reproduced here.

export type XlsxCellType = "n" | "s" | "inlineStr" | "str" | "b" | "e";

export interface XlsxCellSpec {
  column: number;
  value: string | number | boolean | null;
  type?: XlsxCellType;
  style?: number;
}

export interface XlsxRowSpec {
  rowNumber?: number;
  cells: XlsxCellSpec[];
}

export interface XlsxSheetSpec {
  name: string;
  rows: XlsxRowSpec[];
}

export interface XlsxSpec {
  sheets: XlsxSheetSpec[];
  numFmts?: { id: number; code: string }[];
  cellXfs?: { numFmtId: number }[];
  date1904?: boolean;
  omit?: string[];
  store?: boolean;
  dataDescriptor?: boolean;
  corruptCrc?: boolean;
  method?: number;
  sheetXml?: string;
  absoluteTargets?: boolean;
  // The prefix of the relationship attribute of the sheets and the namespace it is bound to (default r and the
  // officeDocument relationships namespace). A prefix bound elsewhere is only read by the fallback spelling.
  relationPrefix?: string;
  relationNamespace?: string;
  declaredSize?: { name: string; bytes: number };
  rawSharedStrings?: string;
  comment?: string;
  extraParts?: boolean;
  zip64?: "entries" | "directory" | "local";
  encrypted?: boolean;
  corruptDeflate?: string;
}

interface Part {
  name: string;
  bytes: Uint8Array;
}

const RELATIONSHIP_NAMESPACE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const EOCD_SIGNATURE = 0x06054b50;
const DATA_DESCRIPTOR_SIGNATURE = 0x08074b50;
const ENCRYPTED_FLAG = 0x0001;
const DATA_DESCRIPTOR_FLAG = 0x08;
const ZIP64_SENTINEL = 0xffffffff;
const ZIP64_COUNT_SENTINEL = 0xffff;
// The extra field and the entry comment the reader has to skip.
const EXTRA_FIELD = new Uint8Array([0xca, 0xfe, 0x00, 0x00]);
const ENTRY_COMMENT = new Uint8Array([0x66, 0x61, 0x62, 0x72, 0x69, 0x63]);

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function columnLetters(column: number): string {
  let letters = "";
  let value = column + 1;
  while (value > 0) {
    const rest = (value - 1) % 26;
    letters = String.fromCharCode(65 + rest) + letters;
    value = Math.floor((value - 1) / 26);
  }
  return letters;
}

function cellXml(cell: XlsxCellSpec, rowNumber: number, shared: Map<string, number>): string {
  const reference = `${columnLetters(cell.column)}${rowNumber}`;
  const style = cell.style === undefined ? "" : ` s="${cell.style}"`;
  const type = cell.type ?? "n";
  if (type === "s") {
    const text = String(cell.value);
    let index = shared.get(text);
    if (index === undefined) {
      index = shared.size;
      shared.set(text, index);
    }
    return `<c r="${reference}"${style} t="s"><v>${index}</v></c>`;
  }
  if (type === "inlineStr") {
    return `<c r="${reference}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(cell.value))}</t></is></c>`;
  }
  if (type === "b") {
    return `<c r="${reference}"${style} t="b"><v>${cell.value ? 1 : 0}</v></c>`;
  }
  if (type === "e") {
    return `<c r="${reference}"${style} t="e"><v>${escapeXml(String(cell.value))}</v></c>`;
  }
  if (type === "str") {
    return `<c r="${reference}"${style} t="str"><v>${escapeXml(String(cell.value))}</v></c>`;
  }
  return `<c r="${reference}"${style}><v>${cell.value}</v></c>`;
}

function sheetXml(sheet: XlsxSheetSpec, shared: Map<string, number>, raw: string | undefined): string {
  if (raw !== undefined) return raw;
  const rows: string[] = [];
  let rowNumber = 0;
  for (const row of sheet.rows) {
    rowNumber = row.rowNumber ?? rowNumber + 1;
    const cells: string[] = [];
    for (const cell of row.cells) {
      if (cell.value === null) continue;
      cells.push(cellXml(cell, rowNumber, shared));
    }
    rows.push(`<row r="${rowNumber}">${cells.join("")}</row>`);
  }
  const header = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`;
  return `${header}<sheetData>${rows.join("")}</sheetData></worksheet>`;
}

function workbookXml(spec: XlsxSpec): string {
  const prefix = spec.relationPrefix ?? "r";
  const namespace = spec.relationNamespace ?? RELATIONSHIP_NAMESPACE;
  const sheets = spec.sheets.map(
    (sheet, index) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${index + 1}" ${prefix}:id="rId${index + 1}"/>`,
  );
  const properties = spec.date1904 === true ? `<workbookPr date1904="1"/>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:${prefix}="${namespace}">${properties}<sheets>${sheets.join("")}</sheets></workbook>`;
}

function relationsXml(spec: XlsxSpec): string {
  const relations: string[] = [];
  for (let index = 0; index < spec.sheets.length; index += 1) {
    const target =
      spec.absoluteTargets === true ? `/xl/worksheets/sheet${index + 1}.xml` : `worksheets/sheet${index + 1}.xml`;
    relations.push(
      `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${target}"/>`,
    );
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relations.join("")}</Relationships>`;
}

function sharedStringsXml(strings: string[]): string {
  const items = strings.map((text) => `<si><t xml:space="preserve">${escapeXml(text)}</t></si>`);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${items.length}" uniqueCount="${items.length}">${items.join("")}</sst>`;
}

function stylesXml(spec: XlsxSpec): string {
  const numFmts = (spec.numFmts ?? []).map(
    (format) => `<numFmt numFmtId="${format.id}" formatCode="${escapeXml(format.code)}"/>`,
  );
  const cellXfs = (spec.cellXfs ?? []).map(
    (xf) => `<xf numFmtId="${xf.numFmtId}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`,
  );
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="${numFmts.length}">${numFmts.join("")}</numFmts><cellXfs count="${cellXfs.length}">${cellXfs.join("")}</cellXfs></styleSheet>`;
}

function contentTypesXml(sheetCount: number): string {
  const overrides: string[] = [];
  for (let index = 0; index < sheetCount; index += 1) {
    overrides.push(
      `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    );
  }
  const header = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`;
  return `${header}${overrides.join("")}</Types>`;
}

const CRC_TABLE = buildCrcTable();

function buildCrcTable(): Uint32Array {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) === 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
}

// The CRC-32 of ISO-HDLC, the one the zip format uses (the check value of "123456789" is 0xCBF43926).
export function crc32(content: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of content) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// The stream API only accepts a view over an ArrayBuffer; a view over a shared buffer is copied.
function asBufferBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return bytes.buffer instanceof ArrayBuffer ? (bytes as Uint8Array<ArrayBuffer>) : bytes.slice();
}

async function deflateRaw(content: Uint8Array): Promise<Uint8Array> {
  const source = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(asBufferBytes(content));
      controller.close();
    },
  });
  const reader = source.pipeThrough(new CompressionStream("deflate-raw")).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const result = await reader.read();
    if (result.done) break;
    chunks.push(result.value);
    total += result.value.byteLength;
  }
  const output = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    output.set(chunk, at);
    at += chunk.byteLength;
  }
  return output;
}

function header(size: number): { bytes: Uint8Array; view: DataView } {
  const bytes = new Uint8Array(size);
  return { bytes, view: new DataView(bytes.buffer) };
}

interface ZipHeaders {
  flags: number;
  method: number;
  crc: number;
  compressed: number;
  original: number;
  dataDescriptor: boolean;
}

function localHeader(name: Uint8Array, headers: ZipHeaders, extra: Uint8Array): Uint8Array {
  const local = header(30 + name.length + extra.length);
  local.view.setUint32(0, LOCAL_SIGNATURE, true);
  local.view.setUint16(4, 20, true);
  local.view.setUint16(6, headers.flags, true);
  local.view.setUint16(8, headers.method, true);
  // With the data-descriptor bit set, the local header carries no size: the central directory does.
  local.view.setUint32(14, headers.dataDescriptor ? 0 : headers.crc, true);
  local.view.setUint32(18, headers.dataDescriptor ? 0 : headers.compressed, true);
  local.view.setUint32(22, headers.dataDescriptor ? 0 : headers.original, true);
  local.view.setUint16(26, name.length, true);
  local.view.setUint16(28, extra.length, true);
  local.bytes.set(name, 30);
  local.bytes.set(extra, 30 + name.length);
  return local.bytes;
}

function centralHeader(
  name: Uint8Array,
  headers: ZipHeaders,
  offset: number,
  crc: number,
  declared: number,
  extra: Uint8Array,
  comment: Uint8Array,
  zip64Local: boolean,
): Uint8Array {
  const central = header(46 + name.length + extra.length + comment.length);
  central.view.setUint32(0, CENTRAL_SIGNATURE, true);
  central.view.setUint16(4, 20, true);
  central.view.setUint16(6, 20, true);
  central.view.setUint16(8, headers.flags, true);
  central.view.setUint16(10, headers.method, true);
  central.view.setUint32(16, crc, true);
  central.view.setUint32(20, declared, true);
  central.view.setUint32(24, zip64Local ? ZIP64_SENTINEL : headers.original, true);
  central.view.setUint16(28, name.length, true);
  central.view.setUint16(30, extra.length, true);
  central.view.setUint16(32, comment.length, true);
  central.view.setUint32(42, zip64Local ? ZIP64_SENTINEL : offset, true);
  central.bytes.set(name, 46);
  central.bytes.set(extra, 46 + name.length);
  central.bytes.set(comment, 46 + name.length + extra.length);
  return central.bytes;
}

function dataDescriptor(headers: ZipHeaders): Uint8Array {
  const descriptor = header(16);
  descriptor.view.setUint32(0, DATA_DESCRIPTOR_SIGNATURE, true);
  descriptor.view.setUint32(4, headers.crc, true);
  descriptor.view.setUint32(8, headers.compressed, true);
  descriptor.view.setUint32(12, headers.original, true);
  return descriptor.bytes;
}

async function zip(parts: Part[], spec: XlsxSpec): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const method = spec.method ?? (spec.store === true ? 0 : 8);
  const hasDataDescriptor = spec.dataDescriptor === true;
  const flags = (hasDataDescriptor ? DATA_DESCRIPTOR_FLAG : 0) | (spec.encrypted === true ? ENCRYPTED_FLAG : 0);
  const extra = spec.extraParts === true ? EXTRA_FIELD : new Uint8Array(0);
  const comment = spec.extraParts === true ? ENTRY_COMMENT : new Uint8Array(0);
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const part of parts) {
    const name = encoder.encode(part.name);
    const deflated = spec.store === true ? part.bytes : await deflateRaw(part.bytes);
    const compressed = spec.corruptDeflate === part.name ? new Uint8Array(32).fill(0xff) : deflated;
    const crc = crc32(part.bytes);
    const headers: ZipHeaders = { flags, method, crc, compressed: compressed.length, original: part.bytes.length, dataDescriptor: hasDataDescriptor };
    const local = localHeader(name, headers, extra);
    const declared = spec.declaredSize?.name === part.name ? spec.declaredSize.bytes : headers.compressed;
    const central = centralHeader(name, headers, offset, spec.corruptCrc === true ? (crc ^ 0xffffffff) >>> 0 : crc, declared, extra, comment, spec.zip64 === "local");
    const descriptor = hasDataDescriptor ? dataDescriptor(headers) : null;
    locals.push(local, compressed);
    if (descriptor !== null) locals.push(descriptor);
    centrals.push(central);
    offset += local.length + compressed.length + (descriptor === null ? 0 : descriptor.length);
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const eocd = header(22);
  eocd.view.setUint32(0, EOCD_SIGNATURE, true);
  eocd.view.setUint16(8, spec.zip64 === "entries" ? ZIP64_COUNT_SENTINEL : parts.length, true);
  eocd.view.setUint16(10, spec.zip64 === "entries" ? ZIP64_COUNT_SENTINEL : parts.length, true);
  eocd.view.setUint32(12, spec.zip64 === "directory" ? ZIP64_SENTINEL : centralSize, true);
  eocd.view.setUint32(16, spec.zip64 === "directory" ? ZIP64_SENTINEL : offset, true);
  const archiveComment = encoder.encode(spec.comment ?? "");
  eocd.view.setUint16(20, archiveComment.length, true);
  const archive = new Uint8Array(offset + centralSize + eocd.bytes.length + archiveComment.length);
  let at = 0;
  for (const part of [...locals, ...centrals, eocd.bytes, archiveComment]) {
    archive.set(part, at);
    at += part.length;
  }
  return archive;
}

export async function buildXlsx(spec: XlsxSpec): Promise<Uint8Array> {
  const shared = new Map<string, number>();
  const sheets = spec.sheets.map((sheet, index) =>
    sheetXml(sheet, shared, spec.sheetXml !== undefined && index === 0 ? spec.sheetXml : undefined),
  );
  const encoder = new TextEncoder();
  const parts: Part[] = [
    { name: "xl/workbook.xml", bytes: encoder.encode(workbookXml(spec)) },
    { name: "xl/_rels/workbook.xml.rels", bytes: encoder.encode(relationsXml(spec)) },
  ];
  sheets.forEach((xml, index) => {
    parts.push({ name: `xl/worksheets/sheet${index + 1}.xml`, bytes: encoder.encode(xml) });
  });
  if (spec.rawSharedStrings !== undefined) {
    parts.push({ name: "xl/sharedStrings.xml", bytes: encoder.encode(spec.rawSharedStrings) });
  } else if (shared.size > 0) {
    parts.push({ name: "xl/sharedStrings.xml", bytes: encoder.encode(sharedStringsXml([...shared.keys()])) });
  }
  if (spec.numFmts !== undefined || spec.cellXfs !== undefined) {
    parts.push({ name: "xl/styles.xml", bytes: encoder.encode(stylesXml(spec)) });
  }
  parts.push({ name: "[Content_Types].xml", bytes: encoder.encode(contentTypesXml(spec.sheets.length)) });
  const omitted = spec.omit ?? [];
  return zip(
    parts.filter((part) => !omitted.includes(part.name)),
    spec,
  );
}

// ---- Export layouts (design §3, §9 bullet 1). Each builder returns a sheet spec for buildXlsx.
// The header names are the ones the mapper reads; a header written twice is a duplicate column.

export type LayoutValue = string | number | null | { value: number; style: number };
export type LayoutRow = LayoutValue[] | Record<string, LayoutValue>;

export interface LayoutOptions {
  // Strings as inline strings instead of shared strings (the reader accepts both).
  inline?: boolean;
  // Metadata or summary rows written before the header row.
  preamble?: LayoutValue[][];
}

// The number format of a time-only cell (not a date: the reader keeps it a number).
export const TIME_STYLES = {
  numFmts: [{ id: 200, code: "hh:mm:ss" }],
  cellXfs: [{ numFmtId: 0 }, { numFmtId: 200 }],
};

export function timeCell(fraction: number): { value: number; style: number } {
  return { value: fraction, style: 1 };
}

function layoutCell(column: number, value: LayoutValue, inline: boolean): XlsxCellSpec | null {
  if (value === null) return null;
  if (typeof value === "object") return { column, value: value.value, style: value.style };
  if (typeof value === "string") return { column, value, type: inline ? "inlineStr" : "s" };
  return { column, value };
}

function layoutValues(headers: string[], row: LayoutRow): LayoutValue[] {
  if (Array.isArray(row)) return row;
  return headers.map((header, index) => (headers.indexOf(header) === index ? (row[header] ?? null) : null));
}

export function layoutSheet(name: string, headers: string[], rows: LayoutRow[], options: LayoutOptions = {}): XlsxSheetSpec {
  const inline = options.inline === true;
  const ordered = [...(options.preamble ?? []), headers, ...rows.map((row) => layoutValues(headers, row))];
  return {
    name,
    rows: ordered.map((values, index) => ({
      rowNumber: index + 1,
      cells: values.flatMap((value, column) => {
        const cell = layoutCell(column, value, inline);
        return cell === null ? [] : [cell];
      }),
    })),
  };
}

export const GL_EXPANDED_HEADERS = [
  "Record Type", "Plan Type", "Grant Number", "Vest Date", "Quantity", "Date Sold", "Proceeds Per Share",
  "Total Proceeds", "Vest Date FMV", "Purchase Date", "Purchase Price", "Adjusted Cost Basis Per Share",
  "Purchase Date Fair Mkt. Value", "Grant Date", "Grant Date FMV", "Qualified Plan?", "Ordinary Income Recognized",
];

export function glExpandedSheet(rows: LayoutRow[], options: LayoutOptions = {}): XlsxSheetSpec {
  return layoutSheet("G&L_Expanded", GL_EXPANDED_HEADERS, rows, options);
}

export const BH_ESPP_HEADERS = [
  "Record Type", "Purchase Date", "Purchase Price", "Purchased Qty.", "Purchase Date FMV", "Tax Collection Shares",
  "Grant Date FMV", "Contribution Source", "Event Type", "Date", "Qty. or Amount",
];

export function benefitEsppSheet(rows: LayoutRow[], options: LayoutOptions = {}): XlsxSheetSpec {
  return layoutSheet("ESPP", BH_ESPP_HEADERS, rows, options);
}

// Duplicate header names: "Vested Qty." twice (BenefitHistory Restricted Stock layout).
export const BH_RESTRICTED_HEADERS = [
  "Record Type", "Grant Number", "Grant Date", "Vest Date", "Granted Qty.", "Vested Qty.", "Vested Qty.",
  "Event Type", "Date", "Qty. or Amount", "Taxable Gain",
];

export function benefitRestrictedSheet(rows: LayoutRow[], options: LayoutOptions = {}): XlsxSheetSpec {
  return layoutSheet("Restricted Stock", BH_RESTRICTED_HEADERS, rows, options);
}

// Duplicate header names: "Vest Date" twice (HoldingByStatus Blocked layout).
export const HOLDING_BLOCKED_HEADERS = [
  "Record Type", "Grant Number", "Vest Date", "Release Date", "First Sellable Date", "Transferable Date",
  "Blocked Qty.", "Est. Market Value", "Vest Date", "Blocked Type",
];

export function holdingBlockedSheet(rows: LayoutRow[], options: LayoutOptions = {}): XlsxSheetSpec {
  return layoutSheet("Blocked", HOLDING_BLOCKED_HEADERS, rows, options);
}

export const HOLDING_UNVESTED_HEADERS = [
  "Record Type", "Grant Number", "Grant Date", "Next Vest Date", "Est. Market Value", "Unvested Qty.",
  "Vest Date", "Granted Qty.", "Market Value at Release", "Unvested Qty.",
];

export function holdingUnvestedSheet(rows: LayoutRow[], options: LayoutOptions = {}): XlsxSheetSpec {
  return layoutSheet("Unvested", HOLDING_UNVESTED_HEADERS, rows, options);
}

export const BENEFIT_TYPE_HEADERS = ["Record Type", "Grant Number", "Granted Qty.", "Sellable Qty.", "Est. Market Value", "Type"];

export function benefitTypeSheet(rows: LayoutRow[], options: LayoutOptions = {}): XlsxSheetSpec {
  return layoutSheet("Restricted Stock", BENEFIT_TYPE_HEADERS, rows, options);
}
