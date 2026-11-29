import { describe, expect, it } from "vitest";
import { readXlsx, XlsxError } from "./xlsx";
import { buildXlsx, crc32, layoutSheet, TIME_STYLES, timeCell } from "./__fixtures__/xlsxWriter";

// Every value below is fabricated: no row of a real export is reproduced.
async function rejection(promise: Promise<unknown>): Promise<XlsxError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(XlsxError);
    return error as XlsxError;
  }
  throw new Error("the reader was expected to refuse the file");
}

// Records the texts handed to the parser, to prove a hostile input never reaches it.
function domParserSpy(): { texts: () => string[]; restore: () => void } {
  const original = DOMParser.prototype.parseFromString;
  const texts: string[] = [];
  const patched: DOMParser["parseFromString"] = function (
    this: DOMParser,
    text: string,
    type: DOMParserSupportedType,
  ): Document {
    texts.push(text);
    return original.call(this, text, type);
  };
  DOMParser.prototype.parseFromString = patched;
  return {
    texts: () => texts,
    restore: () => {
      DOMParser.prototype.parseFromString = original;
    },
  };
}

const SHEET_XML_HEADER =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';

const ONE_CELL = [{ name: "Alpha", rows: [{ rowNumber: 1, cells: [{ column: 0, value: 5 }] }] }];

describe("reader round-trip", () => {
  it("returns the sheet names, the row numbers and the raw cells", async () => {
    const workbook = await readXlsx(
      await buildXlsx({
        sheets: [
          {
            name: "Alpha",
            rows: [
              { rowNumber: 1, cells: [{ column: 0, value: "Label", type: "s" }, { column: 1, value: "Amount", type: "s" }] },
              { rowNumber: 2, cells: [{ column: 0, value: "First", type: "s" }, { column: 1, value: 12.5 }] },
            ],
          },
          { name: "Beta", rows: [{ rowNumber: 1, cells: [{ column: 0, value: 7 }] }] },
        ],
      }),
    );

    expect(workbook.sheets.map((sheet) => sheet.name)).toEqual(["Alpha", "Beta"]);
    expect(workbook.sheets[0].rows.map((row) => row.rowNumber)).toEqual([1, 2]);
    expect(workbook.sheets[0].rows[0].cells).toEqual(["Label", "Amount"]);
    expect(workbook.sheets[0].rows[1].cells).toEqual(["First", 12.5]);
    expect(workbook.sheets[1].rows[0].cells).toEqual([7]);
  });

  it("reads the inline strings, the booleans and the error cells", async () => {
    const workbook = await readXlsx(
      await buildXlsx({
        sheets: [
          {
            name: "Types",
            rows: [
              {
                rowNumber: 1,
                cells: [
                  { column: 0, value: "inline text", type: "inlineStr" },
                  { column: 1, value: true, type: "b" },
                  { column: 2, value: "#REF!", type: "e" },
                  { column: 3, value: "kept as text", type: "str" },
                ],
              },
            ],
          },
        ],
      }),
    );

    expect(workbook.sheets[0].rows[0].cells).toEqual(["inline text", true, null, "kept as text"]);
  });

  it("joins the runs of a shared string", async () => {
    const workbook = await readXlsx(
      await buildXlsx({
        rawSharedStrings:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="1" uniqueCount="1"><si><r><t>one</t></r><r><t xml:space="preserve"> two</t></r></si></sst>',
        sheets: [{ name: "Runs", rows: [{ rowNumber: 1, cells: [{ column: 0, value: "one two", type: "s" }] }] }],
      }),
    );

    expect(workbook.sheets[0].rows[0].cells).toEqual(["one two"]);
  });

  it("leaves the phonetic runs of a shared string out", async () => {
    const workbook = await readXlsx(
      await buildXlsx({
        rawSharedStrings:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="1" uniqueCount="1"><si><r><t>text</t></r><rPh sb="0" eb="4"><t>phonetic</t></rPh></si></sst>',
        sheets: [{ name: "Runs", rows: [{ rowNumber: 1, cells: [{ column: 0, value: "text", type: "s" }] }] }],
      }),
    );

    expect(workbook.sheets[0].rows[0].cells).toEqual(["text"]);
  });

  it("places the cells of a sparse row by their reference and leaves the hole empty", async () => {
    const workbook = await readXlsx(
      await buildXlsx({
        sheets: [
          {
            name: "Sparse",
            rows: [
              {
                rowNumber: 1,
                cells: [
                  { column: 0, value: "left", type: "s" },
                  { column: 2, value: "right", type: "s" },
                ],
              },
            ],
          },
        ],
      }),
    );

    expect(workbook.sheets[0].rows[0].cells).toEqual(["left", null, "right"]);
  });

  it("takes the row number from the row attribute", async () => {
    const workbook = await readXlsx(
      await buildXlsx({
        sheets: [
          {
            name: "Sparse",
            rows: [
              { rowNumber: 4, cells: [{ column: 0, value: "a", type: "s" }] },
              { rowNumber: 9, cells: [{ column: 0, value: "b", type: "s" }] },
            ],
          },
        ],
      }),
    );

    expect(workbook.sheets[0].rows.map((row) => row.rowNumber)).toEqual([4, 9]);
  });
});

describe("archive refusals", () => {
  it("writes the CRC-32 of the standard check vector", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("refuses a file that is not a zip", async () => {
    const error = await rejection(readXlsx(new TextEncoder().encode("this is not a zip")));
    expect(error.kind).toBe("not-a-zip");
  });

  it("refuses a compression method it does not know", async () => {
    const error = await rejection(
      readXlsx(
        await buildXlsx({
          method: 9,
          sheets: [{ name: "Alpha", rows: [{ rowNumber: 1, cells: [{ column: 0, value: 1 }] }] }],
        }),
      ),
    );
    expect(error.kind).toBe("unsupported-zip");
  });

  it.each(["entries", "directory", "local"] as const)("refuses a zip64 archive (%s)", async (variant) => {
    const error = await rejection(readXlsx(await buildXlsx({ zip64: variant, sheets: ONE_CELL })));
    expect(error.kind).toBe("unsupported-zip");
  });

  it("refuses an encrypted member", async () => {
    const error = await rejection(readXlsx(await buildXlsx({ encrypted: true, sheets: ONE_CELL })));
    expect(error.kind).toBe("unsupported-zip");
  });

  it("refuses a member whose checksum does not match the central directory", async () => {
    const error = await rejection(
      readXlsx(
        await buildXlsx({
          corruptCrc: true,
          sheets: [{ name: "Alpha", rows: [{ rowNumber: 1, cells: [{ column: 0, value: 1 }] }] }],
        }),
      ),
    );
    expect(error.kind).toBe("bad-checksum");
  });

  it("refuses a member whose compressed bytes cannot be inflated", async () => {
    const error = await rejection(
      readXlsx(
        await buildXlsx({
          corruptDeflate: "xl/worksheets/sheet1.xml",
          sheets: ONE_CELL,
        }),
      ),
    );
    expect(error.kind).toBe("bad-checksum");
    expect(error.message).toMatch(/inflated/);
  });

  it("refuses an archive whose end is cut", async () => {
    const bytes = await buildXlsx({ sheets: ONE_CELL });
    const error = await rejection(readXlsx(bytes.slice(0, bytes.length - 10)));
    expect(error.kind).toBe("not-a-zip");
  });

  it("refuses an archive whose member data is cut", async () => {
    const error = await rejection(
      readXlsx(
        await buildXlsx({
          declaredSize: { name: "xl/worksheets/sheet1.xml", bytes: 1_000_000 },
          sheets: ONE_CELL,
        }),
      ),
    );
    expect(error.kind).toBe("not-a-zip");
  });

  it("reads a member whose local header carries the data-descriptor bit", async () => {
    const workbook = await readXlsx(
      await buildXlsx({
        dataDescriptor: true,
        sheets: [{ name: "Alpha", rows: [{ rowNumber: 1, cells: [{ column: 0, value: "kept", type: "s" }] }] }],
      }),
    );

    expect(workbook.sheets[0].rows[0].cells).toEqual(["kept"]);
  });

  it("finds the end-of-central-directory record behind a full-length comment", async () => {
    const workbook = await readXlsx(await buildXlsx({ comment: "c".repeat(65535), sheets: ONE_CELL }));

    expect(workbook.sheets[0].rows[0].cells).toEqual([5]);
  });

  it("skips the extra field and the comment of the central directory", async () => {
    const workbook = await readXlsx(await buildXlsx({ extraParts: true, sheets: ONE_CELL }));

    expect(workbook.sheets[0].rows[0].cells).toEqual([5]);
  });

  it("refuses a workbook part that is absent", async () => {
    const error = await rejection(
      readXlsx(
        await buildXlsx({
          omit: ["xl/workbook.xml"],
          sheets: [{ name: "Alpha", rows: [{ rowNumber: 1, cells: [{ column: 0, value: 1 }] }] }],
        }),
      ),
    );
    expect(error.kind).toBe("missing-part");
    expect(error.path).toBe("xl/workbook.xml");
  });

  it("refuses a workbook whose relations part is absent", async () => {
    const error = await rejection(
      readXlsx(await buildXlsx({ omit: ["xl/_rels/workbook.xml.rels"], sheets: ONE_CELL })),
    );
    expect(error.kind).toBe("missing-part");
    expect(error.path).toBe("xl/_rels/workbook.xml.rels");
  });

  it("refuses a shared string whose part is absent", async () => {
    const error = await rejection(
      readXlsx(
        await buildXlsx({
          omit: ["xl/sharedStrings.xml"],
          sheets: [{ name: "Alpha", rows: [{ rowNumber: 1, cells: [{ column: 0, value: "text", type: "s" }] }] }],
        }),
      ),
    );
    expect(error.kind).toBe("missing-part");
    expect(error.path).toBe("xl/sharedStrings.xml");
  });

  it("accepts a workbook without shared strings when no cell uses one", async () => {
    const workbook = await readXlsx(
      await buildXlsx({
        omit: ["xl/sharedStrings.xml"],
        sheets: [
          {
            name: "Alpha",
            rows: [{ rowNumber: 1, cells: [{ column: 0, value: "inline", type: "inlineStr" }, { column: 1, value: 3 }] }],
          },
        ],
      }),
    );

    expect(workbook.sheets[0].rows[0].cells).toEqual(["inline", 3]);
  });

  it("refuses a shared string index that is outside the table", async () => {
    const error = await rejection(
      readXlsx(
        await buildXlsx({
          sheetXml: `${SHEET_XML_HEADER}<sheetData><row r="1"><c r="A1" t="s"><v>9</v></c></row></sheetData></worksheet>`,
          sheets: [
            { name: "Alpha", rows: [] },
            { name: "Beta", rows: [{ rowNumber: 1, cells: [{ column: 0, value: "text", type: "s" }] }] },
          ],
        }),
      ),
    );
    expect(error.kind).toBe("malformed-xml");
  });

  it("refuses a shared string cell that carries no index", async () => {
    const error = await rejection(
      readXlsx(
        await buildXlsx({
          sheetXml: `${SHEET_XML_HEADER}<sheetData><row r="1"><c r="A1" t="s"/></row></sheetData></worksheet>`,
          sheets: [
            { name: "Alpha", rows: [] },
            { name: "Beta", rows: [{ rowNumber: 1, cells: [{ column: 0, value: "text", type: "s" }] }] },
          ],
        }),
      ),
    );
    expect(error.kind).toBe("malformed-xml");
  });

  it("resolves a sheet part named by an absolute relation target", async () => {
    const workbook = await readXlsx(await buildXlsx({ absoluteTargets: true, sheets: ONE_CELL }));

    expect(workbook.sheets[0].rows[0].cells).toEqual([5]);
  });

  it("refuses a browser that cannot inflate", async () => {
    const globals = globalThis as { DecompressionStream?: typeof DecompressionStream };
    const original = globals.DecompressionStream;
    delete globals.DecompressionStream;
    try {
      const error = await rejection(readXlsx(new Uint8Array([1, 2, 3])));
      expect(error.kind).toBe("unsupported-browser");
    } finally {
      globals.DecompressionStream = original;
    }
  });
});

describe("malformed cells", () => {
  it("accepts the last column of a sheet", async () => {
    const workbook = await readXlsx(
      await buildXlsx({
        sheets: [{ name: "Alpha", rows: [{ rowNumber: 1, cells: [{ column: 16383, value: 5 }] }] }],
      }),
    );

    expect(workbook.sheets[0].rows[0].cells.length).toBe(16384);
    expect(workbook.sheets[0].rows[0].cells[16383]).toBe(5);
  });

  it("refuses a reference beyond the last column of a sheet", async () => {
    const error = await rejection(
      readXlsx(
        await buildXlsx({
          sheetXml: `${SHEET_XML_HEADER}<sheetData><row r="1"><c r="XFE1"><v>5</v></c></row></sheetData></worksheet>`,
          sheets: [{ name: "Alpha", rows: [] }],
        }),
      ),
    );
    expect(error.kind).toBe("malformed-xml");
  });
});

describe("xml refusals", () => {
  it("refuses a document type declaration before the parser runs", async () => {
    const spy = domParserSpy();
    try {
      const error = await rejection(
        readXlsx(
          await buildXlsx({
            sheetXml: `<?xml version="1.0"?><!DOCTYPE worksheet SYSTEM "http://example.invalid/x.dtd"><worksheet><sheetData/></worksheet>`,
            sheets: [{ name: "Alpha", rows: [] }],
          }),
        ),
      );
      expect(error.kind).toBe("malformed-xml");
      expect(spy.texts().some((text) => text.includes("<!DOCTYPE"))).toBe(false);
    } finally {
      spy.restore();
    }
  });

  it("refuses an entity declaration before the parser runs", async () => {
    const spy = domParserSpy();
    try {
      const error = await rejection(
        readXlsx(
          await buildXlsx({
            sheetXml: `${SHEET_XML_HEADER}<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>plain</t></is></c></row></sheetData><!-- <!ENTITY a "b"> --></worksheet>`,
            sheets: [{ name: "Alpha", rows: [] }],
          }),
        ),
      );
      expect(error.kind).toBe("malformed-xml");
      expect(spy.texts().some((text) => text.includes("<!ENTITY"))).toBe(false);
    } finally {
      spy.restore();
    }
  });

  it("refuses a broken sheet", async () => {
    const error = await rejection(
      readXlsx(
        await buildXlsx({
          sheetXml: `${SHEET_XML_HEADER}<sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData>`,
          sheets: [{ name: "Alpha", rows: [] }],
        }),
      ),
    );
    expect(error.kind).toBe("malformed-xml");
    expect(error.path).toBe("xl/worksheets/sheet1.xml");
  });
});

describe("size cap", () => {
  const overCap = "x".repeat(21_000_000);

  it("refuses a compressed member above the cap before inflating it", async () => {
    const error = await rejection(
      readXlsx(
        await buildXlsx({
          store: true,
          sheets: [{ name: "Big", rows: [{ rowNumber: 1, cells: [{ column: 0, value: overCap, type: "str" }] }] }],
        }),
      ),
    );
    expect(error.kind).toBe("too-large");
  });

  it("refuses a member whose size, as announced by the central directory, is above the cap", async () => {
    const error = await rejection(
      readXlsx(
        await buildXlsx({
          declaredSize: { name: "xl/worksheets/sheet1.xml", bytes: 21_000_000 },
          sheets: [{ name: "Alpha", rows: [{ rowNumber: 1, cells: [{ column: 0, value: 1 }] }] }],
        }),
      ),
    );
    expect(error.kind).toBe("too-large");
  });

  it("aborts the inflate of a member that grows above the cap", async () => {
    const error = await rejection(
      readXlsx(
        await buildXlsx({
          sheets: [{ name: "Big", rows: [{ rowNumber: 1, cells: [{ column: 0, value: overCap, type: "str" }] }] }],
        }),
      ),
    );
    expect(error.kind).toBe("too-large");
  });
});

describe("date serials", () => {
  const styles = {
    numFmts: [
      { id: 164, code: "d\\-mmm\\-yy" },
      { id: 165, code: "hh:mm:ss" },
      { id: 166, code: "mm:ss" },
      { id: 167, code: "[h]:mm" },
      { id: 168, code: "[Red]mm:ss" },
      { id: 169, code: "yyyy" },
    ],
    cellXfs: [
      { numFmtId: 0 },
      { numFmtId: 14 },
      { numFmtId: 164 },
      { numFmtId: 165 },
      { numFmtId: 166 },
      { numFmtId: 167 },
      { numFmtId: 21 },
      { numFmtId: 168 },
      { numFmtId: 169 },
    ],
  };

  async function readSerial(serial: number, style: number, date1904 = false): Promise<unknown> {
    const workbook = await readXlsx(
      await buildXlsx({
        numFmts: styles.numFmts,
        cellXfs: styles.cellXfs,
        date1904,
        sheets: [{ name: "Dates", rows: [{ rowNumber: 1, cells: [{ column: 0, value: serial, style }] }] }],
      }),
    );
    return workbook.sheets[0].rows[0].cells[0];
  }

  it("converts a cell with a built-in date format", async () => {
    expect(await readSerial(45000, 1)).toBe("2023-03-15");
  });

  it("converts a cell with a custom date format", async () => {
    expect(await readSerial(45000, 2)).toBe("2023-03-15");
  });

  it("converts a cell with a custom format that carries a year", async () => {
    expect(await readSerial(45000, 8)).toBe("2023-03-15");
  });

  it("leaves a time format a number", async () => {
    expect(await readSerial(45000, 3)).toBe(45000);
    expect(await readSerial(45000, 4)).toBe(45000);
    expect(await readSerial(45000, 5)).toBe(45000);
  });

  it("leaves a built-in time format a number", async () => {
    expect(await readSerial(45000, 6)).toBe(45000);
  });

  it("leaves a time-only cell (fraction of a day, time style) a number, never a date", async () => {
    const sheet = layoutSheet("Times", ["Time"], [[timeCell(0.5)]]);
    const workbook = await readXlsx(await buildXlsx({ sheets: [sheet], ...TIME_STYLES }));
    expect(workbook.sheets[0].rows[1].cells).toEqual([0.5]);
  });

  it("leaves a colour in brackets out of the date decision", async () => {
    expect(await readSerial(45000, 7)).toBe(45000);
  });

  it("leaves a number a number when the styles part is absent", async () => {
    const workbook = await readXlsx(
      await buildXlsx({
        numFmts: styles.numFmts,
        cellXfs: styles.cellXfs,
        omit: ["xl/styles.xml"],
        sheets: [{ name: "Dates", rows: [{ rowNumber: 1, cells: [{ column: 0, value: 45000, style: 1 }] }] }],
      }),
    );

    expect(workbook.sheets[0].rows[0].cells[0]).toBe(45000);
  });

  it("converts the first days of the 1900 calendar", async () => {
    expect(await readSerial(1, 1)).toBe("1900-01-01");
    expect(await readSerial(59, 1)).toBe("1900-02-28");
  });

  it("returns null for a serial that is not a day", async () => {
    expect(await readSerial(0, 1)).toBeNull();
    expect(await readSerial(-1, 1)).toBeNull();
  });

  it("returns null for the serial of the day that never happened", async () => {
    expect(await readSerial(60, 1)).toBeNull();
  });

  it("converts the serial that follows the leap bug", async () => {
    expect(await readSerial(61, 1)).toBe("1900-03-01");
  });

  it("uses the 1904 calendar when the workbook asks for it", async () => {
    expect(await readSerial(0, 1, true)).toBe("1904-01-01");
    expect(await readSerial(61, 1, true)).toBe("1904-03-02");
    expect(await readSerial(-1, 1, true)).toBeNull();
  });
});

describe("relation lookup (design §6, W1)", () => {
  // A prefix bound to the relationships namespace: only the namespace-first lookup finds the id.
  it("resolves the sheets through the relation id in its namespace, whatever the prefix", async () => {
    const workbook = await readXlsx(await buildXlsx({ sheets: ONE_CELL, relationPrefix: "relN13" }));
    expect(workbook.sheets.map((sheet) => sheet.name)).toEqual(["Alpha"]);
    expect(workbook.sheets[0].rows[0].cells).toEqual([5]);
  });

  // The r prefix bound to another namespace: only the r:id spelling finds the id.
  it("falls back to the r:id spelling when the r prefix is bound to another namespace", async () => {
    const workbook = await readXlsx(
      await buildXlsx({ sheets: ONE_CELL, relationNamespace: "urn:example:not-relationships" }),
    );
    expect(workbook.sheets.map((sheet) => sheet.name)).toEqual(["Alpha"]);
    expect(workbook.sheets[0].rows[0].cells).toEqual([5]);
  });
});
