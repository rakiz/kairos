# xlsx.ts

Reader for the XLSX exports of the broker (design-etrade-import §6). No runtime dependency: the
platform provides the zip inflate (`DecompressionStream("deflate-raw")`) and the XML parser
(`DOMParser`), nothing else is used. The reader returns raw cells — text stays text, numbers stay
numbers — and reads neither the clock nor the network.

- `readXlsx(bytes)` → `Promise<XlsxWorkbook>`: the sheets in the order of `xl/workbook.xml`, each
  sheet carrying its rows `{ rowNumber, cells }`.
- `XlsxCell` = `string | number | boolean | null`; `null` is an absent cell.
- `XlsxError` is the only class (RULES.md R9): `kind`, `path` (the part; empty for a whole-file
  refusal) and an English message. The UI translates it.

Zip rules:

- the end-of-central-directory record is searched in the last 65 557 bytes;
- sizes, method and local-header offset come from the central directory only, so a local header
  with the data-descriptor bit set (zeroed sizes) is read correctly;
- methods 0 (stored) and 8 (deflate) only, otherwise `unsupported-zip`;
- the CRC-32 of each inflated member is checked against the central directory → `bad-checksum`;
- a member whose compressed size is above 20 MB is refused before it is inflated, and the inflated
  size is counted while the stream runs: above 20 MB the stream is aborted → `too-large`.

XML rules:

- the decoded text is scanned for `<!DOCTYPE` and `<!ENTITY` before the parser runs → `malformed-xml`;
- a `parsererror` after the parsing → `malformed-xml`, with the part name;
- a sheet is parsed as one DOM: the 20 MB caps are what protects the tab.

Cells:

- the row number comes from the `<row r>` attribute, not from the position of the row in the sheet;
- the column comes from the cell `r` attribute (letters → 0-based index); an absent cell is `null`
  and each row is densified to its last present column;
- types: `s` (shared string, the runs joined), `inlineStr` (`is/t`), `str`, `b`, `e` → `null`,
  `n` or absent → the number of the raw text.

Optional parts:

- `xl/sharedStrings.xml` is optional: absent with no `s` cell, nothing happens; an `s` cell without
  the part → `missing-part`; an index outside the table → `malformed-xml`;
- `xl/styles.xml` is optional: absent → no style lookup, no date conversion, the numbers stay numbers.

Date serials:

- a cell whose style (`s` → `cellXfs` → `numFmtId`) is a date format becomes an ISO `yyyy-mm-dd`;
- built-in date ids: 14–17, 22, 27–36, 50–58. The time-only ids 18–21 and 45–47 are not date
  formats: a time cell stays a number. A custom format is a date format when it carries a `y` or a `d`
  outside the quotes and the brackets, or a `m` with no `h`, no `s` and no elapsed token
  (`[h]`, `[m]`, `[s]`) — so `hh:mm:ss`, `mm:ss`, `[h]:mm` and `[Red]mm:ss` stay numbers;
- the 1900 leap bug is applied as Excel does: the serial 60 is the day that never happened → `null`;
- the 1904 epoch is used only when `workbookPr date1904="1"`.

Sheets:

- the names and their `r:id` come from `xl/workbook.xml` and are resolved through
  `xl/_rels/workbook.xml.rels` (absolute or relative targets);
- the reader never refuses a missing sheet name: that is the mapper's job (design §7, M7).

Error kinds: `not-a-zip`, `unsupported-zip`, `missing-part`, `bad-checksum`, `too-large`,
`unsupported-browser`, `malformed-xml`. `unsupported-browser` is decided before the archive is read:
a browser without `DecompressionStream("deflate-raw")` can only fail.

Reading choices, where §6 leaves a case open:

- the 20 MB caps apply to the members the reader inflates; a part it never opens is not counted;
- a numeric cell whose text is not a number is `null`, an unknown cell type keeps its raw text;
- a cell without an `r` attribute takes the column after the previous one, a row without an `r`
  attribute takes the row after the previous one;
- an inflate that fails is a corrupt member → `bad-checksum`;
- a fraction of a serial is dropped: the reader returns a day, not an instant;
- a shared-string index outside the table is `malformed-xml`, with the path of the sheet that uses it;
- the compression method is checked for every entry of the central directory, so a member the reader
  would never open still refuses the file;
- the `name` of the error class is set, so the console shows `XlsxError` and not `Error`.

Fail-closed choices, added by the slice-1 review:

- a zip64 archive is refused (`unsupported-zip`): the zip64 placeholders (entry count `0xFFFF`,
  directory offset and size `0xFFFFFFFF`, and the sizes and offsets of a member) announce values that
  live in a record this reader does not read;
- an encrypted member is refused (`unsupported-zip`): the platform has no key;
- a column beyond the last column of a sheet (XFD, index 16 383) is refused (`malformed-xml`), so a
  forged reference cannot make the reader allocate a huge row;
- a shared-string cell with no index (an empty `<v>`) is refused (`malformed-xml`): it is not the
  index 0;
- a serial that is not a day is `null`: below 1 in the 1900 calendar, below 0 in the 1904 one (which
  starts at 0), on top of the serial 60 of the leap bug;
- the relation id is read in its namespace first, the `r:id` spelling is only the fallback: each path is
  covered by a test (a prefix bound to the relationships namespace, and an `r` prefix bound elsewhere);
- the phonetic runs (`<rPh>`) of a shared string are left out: they carry a reading, not the text.
