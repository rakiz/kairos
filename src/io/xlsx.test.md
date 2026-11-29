# xlsx.test.ts

Tests for the reader of `xlsx.ts`, on the archives built by `__fixtures__/xlsxWriter.ts`. Every
value is fabricated.

- Round-trip: the sheet names, the row numbers and the raw cells; the inline strings, the booleans
  and the error cells; the runs of a shared string joined back (a raw `sharedStrings.xml` with
  several `<r><t>` runs); the phonetic runs (`<rPh>`) left out.
- Checksum: the writer's CRC-32 matches the standard check value (`"123456789"` → `0xCBF43926`), and
  every fixture is read back with its checksum verified against the central directory.
- Placement: the cells of a sparse row are placed by their reference and the hole stays `null`; the
  row number comes from the `<row r>` attribute; the last column of a sheet (XFD) is accepted and a
  column beyond it is refused.
- Refusals: a file that is not a zip (`not-a-zip`), a method 9 (`unsupported-zip`), the three zip64
  placeholders (`unsupported-zip`), an encrypted member (`unsupported-zip`), a checksum that does not
  match the central directory (`bad-checksum`), compressed bytes that cannot be inflated
  (`bad-checksum`), an archive whose end or member data is cut (`not-a-zip`), an absent workbook part
  (`missing-part`), an absent workbook relations part (`missing-part`), an `s` cell without the shared
  strings (`missing-part`), an index outside the shared-string table (`malformed-xml`), a shared
  string cell with no index (`malformed-xml`), a browser without `DecompressionStream`
  (`unsupported-browser`).
- Relation lookup: a prefix bound to the relationships namespace resolves (the namespace path only); an
  `r` prefix bound to another namespace resolves through the `r:id` spelling (the fallback only). Removing
  either path fails exactly one of the two tests.
- Accepted variants: the shared strings absent when no cell uses one, the data-descriptor bit set on
  the local headers, an absolute relation target, an archive comment of the full 65 535 bytes, a
  non-empty extra field and entry comment in the central directory.
- XML: a document type declaration and an entity declaration (inside a comment, so the document
  itself is valid) are refused before the parser runs — the parser never sees that text; a broken
  sheet is refused after it (`malformed-xml`).
- Size cap: a compressed member above 20 MB is refused before it is inflated, a member whose size
  the central directory announces above the cap is refused, and a member that grows above 20 MB while
  it inflates aborts the stream (`too-large`).
- Date serials: the built-in id 14, the custom `d-mmm-yy` and a custom `yyyy` become ISO dates; the
  time formats `hh:mm:ss`, `mm:ss`, `[h]:mm`, the built-in time id 21 and the colour `[Red]mm:ss`
  stay numbers; the styles part absent keeps the numbers; the serials 1 and 59 → `1900-01-01` and
  `1900-02-28`; the serial 0 and the negative serials → `null`; the serial 60 → `null`; the serial
  61 → `1900-03-01`; the 1904 calendar when the workbook asks for it.
