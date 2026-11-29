// XLSX reader for the E*TRADE exports (design §6). Zero runtime dependency: the platform
// provides the zip inflate and the XML parser, and the reader trusts nothing else.
//
// The reader returns raw cells (text stays text, numbers stay numbers); parsing the values
// is the mapper's job (§7).

import { isIsoDate } from "../util/guards";

export type XlsxErrorKind =
  | "not-a-zip"
  | "unsupported-zip"
  | "missing-part"
  | "bad-checksum"
  | "too-large"
  | "unsupported-browser"
  | "malformed-xml";

export class XlsxError extends Error {
  constructor(
    readonly kind: XlsxErrorKind,
    readonly path: string,
    message: string,
  ) {
    super(message);
    this.name = "XlsxError";
  }
}

export type XlsxCell = string | number | boolean | null;

export interface XlsxWorkbook {
  sheets: { name: string; rows: { rowNumber: number; cells: XlsxCell[] }[] }[];
}

// A member larger than this is refused rather than inflated (design §6, size cap).
const MAX_PART_BYTES = 20 * 1024 * 1024;

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
// The end-of-central-directory record sits in the last 65 557 bytes (22 bytes of record + 65 535 of comment).
const EOCD_SEARCH_WINDOW = 65_557;
const EOCD_RECORD_SIZE = 22;

const WORKBOOK_PART = "xl/workbook.xml";
const WORKBOOK_RELS_PART = "xl/_rels/workbook.xml.rels";
const SHARED_STRINGS_PART = "xl/sharedStrings.xml";
const STYLES_PART = "xl/styles.xml";
const RELATIONSHIP_NAMESPACE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const ELEMENT_NODE = 1;
const MS_PER_DAY = 86_400_000;
// The walk up the tree stops there: a part is far shallower (RULES.md R2).
const MAX_XML_DEPTH = 512;
// The last column of a sheet (XFD): a reference beyond it is refused, never allocated.
const MAX_COLUMN = 16383;
// General-purpose bit 0: the member is encrypted.
const ENCRYPTED_FLAG = 0x0001;
// The zip64 placeholders: the real values live in a record this reader does not read.
const ZIP64_SENTINEL = 0xffffffff;
const ZIP64_COUNT_SENTINEL = 0xffff;

// Built-in number format ids that Excel renders as a date (design §6, date serials).
// The time-only ids 18–21 and 45–47 are not there: a time cell stays a number.
const BUILTIN_DATE_FORMAT_IDS = new Set([
  14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58,
]);

interface ZipEntry {
  name: string;
  method: number;
  crc: number;
  compressedSize: number;
  localOffset: number;
}

interface ZipArchive {
  bytes: Uint8Array;
  entries: Map<string, ZipEntry>;
}

interface StyleTable {
  numFmtIds: number[];
  formatCodes: Map<number, string>;
}

interface SheetContext {
  sharedStrings: string[] | null;
  styles: StyleTable | null;
  date1904: boolean;
}

function dataViewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

// The inflate is checked before the archive is even read: a browser without it can only fail.
function assertInflateSupport(): void {
  if (!("DecompressionStream" in globalThis)) {
    throw new XlsxError("unsupported-browser", "", "this browser cannot inflate a deflate-raw stream");
  }
  try {
    new DecompressionStream("deflate-raw");
  } catch {
    throw new XlsxError("unsupported-browser", "", "this browser cannot inflate a deflate-raw stream");
  }
}

function findCentralDirectoryOffset(bytes: Uint8Array): number {
  const view = dataViewOf(bytes);
  const earliest = Math.max(0, bytes.length - EOCD_SEARCH_WINDOW);
  for (let offset = bytes.length - EOCD_RECORD_SIZE; offset >= earliest; offset -= 1) {
    if (view.getUint32(offset, true) !== EOCD_SIGNATURE) continue;
    // The comment length is the only way to tell a real record from a signature inside the data.
    if (offset + EOCD_RECORD_SIZE + view.getUint16(offset + 20, true) === bytes.length) return offset;
  }
  throw new XlsxError("not-a-zip", "", "no end-of-central-directory record");
}

function readCentralEntry(bytes: Uint8Array, view: DataView, cursor: number): ZipEntry {
  if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== CENTRAL_SIGNATURE) {
    throw new XlsxError("not-a-zip", "", "corrupt central directory");
  }
  const nameLength = view.getUint16(cursor + 28, true);
  const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
  const flags = view.getUint16(cursor + 8, true);
  const compressedSize = view.getUint32(cursor + 20, true);
  const uncompressedSize = view.getUint32(cursor + 24, true);
  const localOffset = view.getUint32(cursor + 42, true);
  // An encrypted member is refused: the platform has no key, so the bytes would be garbage.
  if ((flags & ENCRYPTED_FLAG) !== 0) {
    throw new XlsxError("unsupported-zip", name, "an encrypted member is not supported");
  }
  // The zip64 sentinels mean the real values live in a zip64 record this reader does not read.
  if (compressedSize === ZIP64_SENTINEL || uncompressedSize === ZIP64_SENTINEL || localOffset === ZIP64_SENTINEL) {
    throw new XlsxError("unsupported-zip", name, "a zip64 member is not supported");
  }
  return {
    name,
    method: view.getUint16(cursor + 10, true),
    crc: view.getUint32(cursor + 16, true),
    compressedSize,
    localOffset,
  };
}

// Every size, method and offset comes from the central directory; the local headers may lie
// when the data-descriptor bit is set (design §6, zip rules).
function readCentralDirectory(bytes: Uint8Array, eocdOffset: number): ZipEntry[] {
  const view = dataViewOf(bytes);
  const entryCount = view.getUint16(eocdOffset + 10, true);
  const directoryOffset = view.getUint32(eocdOffset + 16, true);
  const directorySize = view.getUint32(eocdOffset + 12, true);
  // A zip64 archive announces its real values elsewhere; the reader refuses it rather than guess.
  if (entryCount === ZIP64_COUNT_SENTINEL || directoryOffset === ZIP64_SENTINEL || directorySize === ZIP64_SENTINEL) {
    throw new XlsxError("unsupported-zip", "", "a zip64 archive is not supported");
  }
  if (directoryOffset + directorySize > bytes.length) {
    throw new XlsxError("not-a-zip", "", "the central directory is out of bounds");
  }
  const entries: ZipEntry[] = [];
  let cursor = directoryOffset;
  for (let index = 0; index < entryCount; index += 1) {
    entries.push(readCentralEntry(bytes, view, cursor));
    cursor +=
      46 +
      view.getUint16(cursor + 28, true) +
      view.getUint16(cursor + 30, true) +
      view.getUint16(cursor + 32, true);
  }
  return entries;
}

function assertSupportedMethods(entries: ZipEntry[]): void {
  for (const entry of entries) {
    if (entry.method !== 0 && entry.method !== 8) {
      throw new XlsxError("unsupported-zip", entry.name, `compression method ${entry.method} is not supported`);
    }
  }
}

function readMemberBytes(bytes: Uint8Array, entry: ZipEntry): Uint8Array {
  const view = dataViewOf(bytes);
  if (entry.localOffset + 30 > bytes.length || view.getUint32(entry.localOffset, true) !== LOCAL_SIGNATURE) {
    throw new XlsxError("not-a-zip", entry.name, "missing local file header");
  }
  // Only the name and extra-field lengths are read here: the sizes live in the central directory.
  const nameLength = view.getUint16(entry.localOffset + 26, true);
  const extraLength = view.getUint16(entry.localOffset + 28, true);
  const start = entry.localOffset + 30 + nameLength + extraLength;
  const end = start + entry.compressedSize;
  if (end > bytes.length) {
    throw new XlsxError("not-a-zip", entry.name, "the member data is truncated");
  }
  return bytes.subarray(start, end);
}

function concatChunks(chunks: Uint8Array[], total: number): Uint8Array {
  const output = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    output.set(chunk, at);
    at += chunk.byteLength;
  }
  return output;
}

// The stream API only accepts a view over an ArrayBuffer; a view over a shared buffer is copied.
function asBufferBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return bytes.buffer instanceof ArrayBuffer ? (bytes as Uint8Array<ArrayBuffer>) : bytes.slice();
}

// The inflated size is counted while the stream runs, and the stream is aborted above the cap:
// the central directory may announce a small member that inflates into a large one.
async function inflate(compressed: Uint8Array, path: string): Promise<Uint8Array> {
  const source = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(asBufferBytes(compressed));
      controller.close();
    },
  });
  const reader = source.pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) break;
      total += result.value.byteLength;
      if (total > MAX_PART_BYTES) {
        await reader.cancel();
        throw new XlsxError("too-large", path, "the inflated member is above the 20 MB cap");
      }
      chunks.push(result.value);
    }
  } catch (error) {
    if (error instanceof XlsxError) throw error;
    throw new XlsxError("bad-checksum", path, "the member could not be inflated");
  }
  return concatChunks(chunks, total);
}

async function readMember(archive: ZipArchive, entry: ZipEntry): Promise<Uint8Array> {
  if (entry.compressedSize > MAX_PART_BYTES) {
    throw new XlsxError("too-large", entry.name, "the compressed member is above the 20 MB cap");
  }
  const compressed = readMemberBytes(archive.bytes, entry);
  // A stored member is as large as its compressed size, which the check above already bounds.
  const content = entry.method === 0 ? compressed : await inflate(compressed, entry.name);
  if (crc32(content) !== entry.crc) {
    throw new XlsxError("bad-checksum", entry.name, "the checksum does not match the central directory");
  }
  return content;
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

function crc32(content: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of content) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// A document type or an entity declaration is refused before the parser sees it (design §6, XML rule).
function decodeXml(content: Uint8Array, path: string): Document {
  const text = new TextDecoder("utf-8").decode(content);
  if (text.includes("<!DOCTYPE") || text.includes("<!ENTITY")) {
    throw new XlsxError("malformed-xml", path, "a document type or an entity declaration is refused");
  }
  const document = new DOMParser().parseFromString(text, "application/xml");
  if (document.getElementsByTagName("parsererror").length > 0) {
    throw new XlsxError("malformed-xml", path, "the part is not well-formed XML");
  }
  return document;
}

function elementsByLocalName(root: Document | Element, name: string): Element[] {
  return Array.from(root.getElementsByTagNameNS("*", name));
}

function childElements(parent: Element): Element[] {
  const children: Element[] = [];
  for (const node of Array.from(parent.childNodes)) {
    if (node.nodeType === ELEMENT_NODE) children.push(node as Element);
  }
  return children;
}

function childText(element: Element, tagName: string): string {
  for (const child of childElements(element)) {
    if (child.localName === tagName) return child.textContent ?? "";
  }
  return "";
}

// A shared string may be split into several runs: they are joined back (design §6, cell types).
// The phonetic runs (<rPh>) carry a reading of the text, not the text itself: they are skipped.
function descendantText(element: Element, tagName: string): string {
  let text = "";
  for (const child of elementsByLocalName(element, tagName)) {
    if (hasPhoneticAncestor(child)) continue;
    text += child.textContent ?? "";
  }
  return text;
}

function hasPhoneticAncestor(element: Element): boolean {
  let parent = element.parentElement;
  for (let depth = 0; parent !== null && depth < MAX_XML_DEPTH; depth += 1) {
    if (parent.localName === "rPh") return true;
    parent = parent.parentElement;
  }
  return false;
}

function parseSharedStrings(document: Document): string[] {
  return elementsByLocalName(document, "si").map((item) => descendantText(item, "t"));
}

function parseStyles(document: Document): StyleTable {
  const formatCodes = new Map<number, string>();
  for (const numFmt of elementsByLocalName(document, "numFmt")) {
    const id = Number(numFmt.getAttribute("numFmtId"));
    const code = numFmt.getAttribute("formatCode");
    if (Number.isFinite(id) && code !== null) formatCodes.set(id, code);
  }
  const numFmtIds: number[] = [];
  for (const cellXfs of elementsByLocalName(document, "cellXfs")) {
    for (const xf of childElements(cellXfs)) {
      if (xf.localName === "xf") numFmtIds.push(Number(xf.getAttribute("numFmtId") ?? "0"));
    }
  }
  return { numFmtIds, formatCodes };
}

// The format code is split into the bare text and the bracketed sections: a colour such as
// [Red] must not be read as a day, and an elapsed time such as [h] must not be read as a month.
function splitFormatCode(code: string): { bare: string; brackets: string[] } {
  let bare = "";
  const brackets: string[] = [];
  let index = 0;
  while (index < code.length) {
    const character = code[index];
    if (character === '"') {
      const end = code.indexOf('"', index + 1);
      index = end === -1 ? code.length : end + 1;
      continue;
    }
    if (character === "\\") {
      index += 2;
      continue;
    }
    if (character === "[") {
      const end = code.indexOf("]", index + 1);
      brackets.push(end === -1 ? code.slice(index + 1) : code.slice(index + 1, end));
      index = end === -1 ? code.length : end + 1;
      continue;
    }
    bare += character;
    index += 1;
  }
  return { bare, brackets };
}

// A custom format is a date format when it carries a year or a day, or a month without any
// hour, minute or elapsed-time token (design §6, date serials).
function isDateFormatCode(code: string): boolean {
  const { bare, brackets } = splitFormatCode(code);
  const text = bare.toLowerCase();
  if (text.includes("y") || text.includes("d")) return true;
  if (!text.includes("m")) return false;
  if (text.includes("h") || text.includes("s")) return false;
  return !brackets.some((token) => /^[hms]$/i.test(token));
}

function isDateFormat(styles: StyleTable, numFmtId: number): boolean {
  if (BUILTIN_DATE_FORMAT_IDS.has(numFmtId)) return true;
  const code = styles.formatCodes.get(numFmtId);
  return code !== undefined && isDateFormatCode(code);
}

// Excel's 1900 calendar counts a day that never happened (1900-02-29): serial 60 is invalid.
// Serial 0 is not a day in either calendar (the 1904 one starts at 0), so it is refused too.
function serialToIsoDate(serial: number, date1904: boolean): string | null {
  if (!Number.isFinite(serial)) return null;
  const whole = Math.floor(serial);
  if (date1904 ? whole < 0 : whole < 1) return null;
  if (!date1904 && whole === 60) return null;
  const base = date1904
    ? Date.UTC(1904, 0, 1)
    : whole < 60
      ? Date.UTC(1899, 11, 31)
      : Date.UTC(1899, 11, 30);
  const date = new Date(base + whole * MS_PER_DAY);
  if (Number.isNaN(date.getTime())) return null;
  const iso = date.toISOString().slice(0, 10);
  return isIsoDate(iso) ? iso : null;
}

// The column of a reference: the letters are the column, the digits are the row.
function columnOf(reference: string): number | null {
  const letters = /^[A-Za-z]+/.exec(reference);
  if (letters === null) return null;
  let index = 0;
  for (const letter of letters[0].toUpperCase()) {
    index = index * 26 + (letter.charCodeAt(0) - 64);
  }
  return index - 1;
}

function applyDateFormat(value: number, cell: Element, context: SheetContext): XlsxCell {
  const styles = context.styles;
  if (styles === null) return value;
  const styleIndex = cell.getAttribute("s");
  if (styleIndex === null) return value;
  const numFmtId = styles.numFmtIds[Number(styleIndex)];
  if (numFmtId === undefined) return value;
  if (!isDateFormat(styles, numFmtId)) return value;
  return serialToIsoDate(value, context.date1904);
}

function readSharedString(cell: Element, context: SheetContext, path: string): XlsxCell {
  if (context.sharedStrings === null) {
    throw new XlsxError("missing-part", SHARED_STRINGS_PART, "a shared string is used but the part is absent");
  }
  const raw = childText(cell, "v");
  // An empty value is not the index 0: it is a cell that says nothing.
  if (raw.trim() === "") {
    throw new XlsxError("malformed-xml", path, "the shared string cell carries no index");
  }
  const index = Number(raw);
  if (!Number.isInteger(index)) {
    throw new XlsxError("malformed-xml", path, "the shared string index is not a number");
  }
  const text = context.sharedStrings[index];
  if (text === undefined) {
    throw new XlsxError("malformed-xml", path, `the shared string ${index} is outside the table`);
  }
  return text;
}

function readCell(cell: Element, context: SheetContext, path: string): XlsxCell {
  const type = cell.getAttribute("t") ?? "n";
  const raw = childText(cell, "v");
  if (type === "s") return readSharedString(cell, context, path);
  if (type === "inlineStr") return descendantText(cell, "t");
  if (type === "str") return raw;
  if (type === "b") return raw === "1" || raw.toLowerCase() === "true";
  if (type === "e") return null;
  if (type !== "n") return raw;
  if (raw.trim() === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  return applyDateFormat(value, cell, context);
}

// The cells of a row are placed by their reference; the absent ones stay null (design §6, cell placement).
function parseRow(row: Element, context: SheetContext, path: string): XlsxCell[] {
  const cells: (XlsxCell | undefined)[] = [];
  let column = -1;
  for (const cellElement of childElements(row)) {
    if (cellElement.localName !== "c") continue;
    column += 1;
    const reference = cellElement.getAttribute("r");
    if (reference !== null) {
      const referenced = columnOf(reference);
      if (referenced !== null) column = referenced;
    }
    // A reference beyond the last column of a sheet is refused, never allocated.
    if (column > MAX_COLUMN) {
      throw new XlsxError("malformed-xml", path, "the row reaches beyond the last column of a sheet");
    }
    cells[column] = readCell(cellElement, context, path);
  }
  return densify(cells);
}

function densify(cells: (XlsxCell | undefined)[]): XlsxCell[] {
  let last = -1;
  for (let index = 0; index < cells.length; index += 1) {
    if (cells[index] !== undefined) last = index;
  }
  const dense: XlsxCell[] = [];
  for (let index = 0; index <= last; index += 1) {
    dense.push(cells[index] ?? null);
  }
  return dense;
}

type SheetRows = XlsxWorkbook["sheets"][number]["rows"];

// The row number comes from the row attribute, not from the position in the sheet (design §6).
function parseSheet(document: Document, context: SheetContext, path: string): SheetRows {
  const rows: SheetRows = [];
  let previousRow = 0;
  for (const rowElement of elementsByLocalName(document, "row")) {
    const attribute = rowElement.getAttribute("r");
    const rowNumber = attribute !== null && /^\d+$/.test(attribute) ? Number(attribute) : previousRow + 1;
    previousRow = rowNumber;
    rows.push({ rowNumber, cells: parseRow(rowElement, context, path) });
  }
  return rows;
}

function resolvePartPath(base: string, target: string): string {
  const combined = target.startsWith("/") ? target.slice(1) : `${base}/${target}`;
  const segments: string[] = [];
  for (const segment of combined.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return segments.join("/");
}

async function readRelations(archive: ZipArchive): Promise<Map<string, string>> {
  const entry = archive.entries.get(WORKBOOK_RELS_PART);
  if (entry === undefined) {
    throw new XlsxError("missing-part", WORKBOOK_RELS_PART, "the workbook relations part is absent");
  }
  const document = decodeXml(await readMember(archive, entry), WORKBOOK_RELS_PART);
  const relations = new Map<string, string>();
  for (const relation of elementsByLocalName(document, "Relationship")) {
    const id = relation.getAttribute("Id");
    const target = relation.getAttribute("Target");
    if (id !== null && target !== null) relations.set(id, target);
  }
  return relations;
}

function hasDate1904(document: Document): boolean {
  for (const properties of elementsByLocalName(document, "workbookPr")) {
    const flag = properties.getAttribute("date1904");
    if (flag === "1" || flag === "true") return true;
  }
  return false;
}

// The sheet names and their parts come from the workbook and its relations; a missing sheet name
// is the mapper's problem, never the reader's (design §6, M7).
async function readWorkbook(archive: ZipArchive): Promise<{ sheets: { name: string; part: string }[]; date1904: boolean }> {
  const entry = archive.entries.get(WORKBOOK_PART);
  if (entry === undefined) {
    throw new XlsxError("missing-part", WORKBOOK_PART, "the workbook part is absent");
  }
  const document = decodeXml(await readMember(archive, entry), WORKBOOK_PART);
  const relations = await readRelations(archive);
  const sheets: { name: string; part: string }[] = [];
  for (const sheet of elementsByLocalName(document, "sheet")) {
    const name = sheet.getAttribute("name") ?? "";
    // The relation id is read in its namespace first: the prefix is only a convention.
    const relationId = sheet.getAttributeNS(RELATIONSHIP_NAMESPACE, "id") ?? sheet.getAttribute("r:id");
    if (relationId === null) {
      throw new XlsxError("missing-part", WORKBOOK_RELS_PART, `the sheet "${name}" has no relation`);
    }
    const target = relations.get(relationId);
    if (target === undefined) {
      throw new XlsxError("missing-part", WORKBOOK_RELS_PART, `the relation "${relationId}" is unknown`);
    }
    sheets.push({ name, part: resolvePartPath("xl", target) });
  }
  return { sheets, date1904: hasDate1904(document) };
}

async function readOptionalPart<T>(
  archive: ZipArchive,
  path: string,
  parse: (document: Document) => T,
): Promise<T | null> {
  const entry = archive.entries.get(path);
  if (entry === undefined) return null;
  return parse(decodeXml(await readMember(archive, entry), path));
}

export async function readXlsx(bytes: Uint8Array): Promise<XlsxWorkbook> {
  assertInflateSupport();
  const eocdOffset = findCentralDirectoryOffset(bytes);
  const entries = readCentralDirectory(bytes, eocdOffset);
  assertSupportedMethods(entries);
  const archive: ZipArchive = { bytes, entries: new Map(entries.map((entry) => [entry.name, entry])) };
  const workbook = await readWorkbook(archive);
  const context: SheetContext = {
    sharedStrings: await readOptionalPart(archive, SHARED_STRINGS_PART, parseSharedStrings),
    styles: await readOptionalPart(archive, STYLES_PART, parseStyles),
    date1904: workbook.date1904,
  };
  const sheets: XlsxWorkbook["sheets"] = [];
  for (const reference of workbook.sheets) {
    const entry = archive.entries.get(reference.part);
    if (entry === undefined) {
      throw new XlsxError("missing-part", reference.part, "the sheet part is absent");
    }
    const document = decodeXml(await readMember(archive, entry), reference.part);
    sheets.push({ name: reference.name, rows: parseSheet(document, context, reference.part) });
  }
  return { sheets };
}
