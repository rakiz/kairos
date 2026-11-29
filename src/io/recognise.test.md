# recognise.test.ts

Tests for `recognise.ts` over fabricated workbooks built with the fixture writer (never `samples/`).
Covers: slot recognition by header row, the holding candidates (two slots), a benefit sheet not counted as a
cross-check, an unknown workbook with no candidate, and the column letter helper.

attempt 9.6: the nine real export shapes are asserted (slot or dropped reason per shape, fabricated layouts with the same headers); a superset restricted-stock sheet alone is the cross-check; a benefit-type-only file is dropped.
