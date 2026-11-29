# etrade.integration.test.ts

Structure-only test of the local E*TRADE samples (`samples/etrade/`, git-ignored, never committed). Skipped
when the directory is absent, so it is skipped in CI by construction.

- Asserts: nine `.xlsx` files parse with rows; each mapper-required sheet exists and carries the headers the
  mapper matches (`G&L_Expanded`, `ESPP`, `Restricted Stock`, `Blocked`, `Unvested`), the first row carrying
  the whole set is the header row; the G&L `Record Type` column parses (non-empty record cells); the `Summary`
  row exists and its `Quantity` cell is populated.
- Never prints, logs or asserts on a value. A header violation fails with the header name only.
- Assumption results on the sample: (1) `Record Type` is the record-type header: CONFIRMED, present on the G&L
  sheet. (2) `Ordinary Income Recognized` is a header on the G&L sheet: CONFIRMED; but its cell on the Summary row
  is EMPTY, so the Summary gain is NOT a source (the mapper's gain control is skipped, design §5.6). Asserted
  structurally (attempt 9.6): the Summary gain cell is empty; the value itself is never read.
- Attempt 9.6: the nine real files classify to the expected slot or dropped reason (names only, §2): see the table in
  `recognise.test.ts`. G&L_Collapsed = cross-check only; the three collapsed variants = subset-of-expanded.
- The header lists are IMPORTED from `etrade.ts` (exported since attempt 9.3: GL_HEADERS, ESPP_HEADERS, RS_HEADERS, BLOCKED_HEADERS, UNVESTED_HEADERS), so they cannot drift from the mapper.
