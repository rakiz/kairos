# xlsxWriter.ts

Test helper: builds XLSX bytes in memory, so the reader can be tested without a binary fixture
(design-etrade-import §9). It writes the zip by hand — local headers, central directory, end of
central directory — with the CRC-32 of each part, and the parts themselves in the layout Excel uses
(workbook, workbook relations, one part per sheet, shared strings, styles).

`buildXlsx(spec)` → `Promise<Uint8Array>`:

- `sheets`: `{ name, rows: [{ rowNumber?, cells: [{ column, value, type?, style? }] }] }`. The
  column is 0-based and becomes the cell reference (`A1`, `B2`); a cell with a `null` value is left
  out, which is how a sparse row is built. The row number is the one given, or the previous one + 1.
- `type`: `n` (default), `s` (a shared string; the writer collects the table), `inlineStr`, `str`,
  `b`, `e`.
- `style`: the index of the style in `cellXfs`.
- `numFmts` and `cellXfs`: the number formats and the styles of the workbook. `xl/styles.xml` is
  written only when one of them is given.
- `date1904`: writes `workbookPr date1904="1"`.
- `omit`: the parts to leave out of the archive (`xl/workbook.xml`, `xl/sharedStrings.xml`, …).
- `store`: writes the parts uncompressed (method 0).
- `dataDescriptor`: sets the data-descriptor bit on the local headers and zeroes their sizes.
- `corruptCrc`: writes a wrong CRC in the central directory.
- `method`: the compression method announced in the headers (9 → `unsupported-zip`).
- `sheetXml`: raw XML for the first sheet, to build broken or hostile XML.
- `absoluteTargets`: the relations name the sheet parts with an absolute target.
- `relationPrefix`: the prefix of the sheet relation attribute (default `r`); a prefix such as `relN13`
  is only read by the namespace-first lookup.
- `relationNamespace`: the namespace the `r` prefix is bound to (default the officeDocument relationships
  namespace); another namespace leaves the id only reachable through the `r:id` spelling.
- `declaredSize`: `{ name, bytes }` — the compressed size the central directory announces for that
  part, whatever the real one is. It builds an archive that lies about its sizes, which is what the
  size cap and the truncation checks must survive.
- `rawSharedStrings`: the raw `xl/sharedStrings.xml`, to build shared strings with several runs or
  with phonetic runs.
- `comment`: the comment of the archive, written after the end-of-central-directory record.
- `extraParts`: writes a non-empty extra field (local and central headers) and a non-empty comment
  in each central directory entry.
- `zip64`: `"entries"`, `"directory"` or `"local"` — writes the zip64 placeholders in the
  end-of-central-directory record or in the central directory.
- `encrypted`: sets the encrypted bit of the general-purpose flags.
- `corruptDeflate`: the name of a part whose compressed bytes are replaced by noise, so the inflate
  fails.

The values used in the tests are fabricated: no row of a real export is reproduced here.

`crc32(content)` is exported: it is the CRC-32 of ISO-HDLC, the one the zip format uses, and the
test asserts its standard check value (`"123456789"` → `0xCBF43926`).

Export layouts (design-etrade-import §3, §9 bullet 1). They sit on the primitives above and change
nothing in them:

- `layoutSheet(name, headers, rows, options)`: a sheet from a header list and rows. A row is an array
  aligned to the headers (it can carry a duplicated header twice) or a record keyed by header name (a
  duplicated header takes the value at its first occurrence only). `options.inline` writes the strings as
  inline strings; `options.preamble` writes metadata rows before the header row.
- `LayoutValue`: a string, a number, `null` (absent) or `timeCell(fraction)` (a time-format cell, style 1 of
  `TIME_STYLES`, which the caller passes to `buildXlsx` with `...TIME_STYLES`).
- The six builders (the design's §9 "five expanded" counts files, not layouts), with their header lists exported: `glExpandedSheet` (`G&L_Expanded`, the first
  sheet), `benefitEsppSheet` (`ESPP`), `benefitRestrictedSheet` (`Restricted Stock`, `Vested Qty.` twice),
  `holdingBlockedSheet` (`Blocked`, `Vest Date` twice), `holdingUnvestedSheet` (`Unvested`, `Unvested Qty.`
  twice), and `benefitTypeSheet` (the holding-by-benefit-type `Restricted Stock`).
- The header names are the ones the mapper reads; the record types, the `$`, `%` and `--` placeholders,
  the mixed date formats and the summary rows are written by the caller (every value fabricated).
