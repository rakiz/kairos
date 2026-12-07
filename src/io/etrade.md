# etrade.ts

View mapper of the E*TRADE exports (design-etrade-import §7.1 to §7.3, §5.1 to §5.7, §5.9). Pure over
its arguments: `mapEtradeWorkbooks(input)` reads no file, no clock, no DOM. The UI recognises the files
and passes the parsed workbooks in; the reader (`xlsx.ts`) is the only producer.

- Types: `FieldStatus`, `Tracked<T>` (value, proposal, status, source), `EtradeInput`, `ParsedRsuLot`,
  `ParsedEsppLot`, `EtradeImportResult`, exactly as §7.1 — plus the additive admitted-file slots on
  `EtradeInput` (`glFileName`, `benefitFileName`, `holdingStatusFileName`, `byStatusFileName`,
  `holdingBenefitTypeFileName`), naming the file the parse read.
- Views: G&L expanded (first sheet), BenefitHistory (`ESPP`, `Restricted Stock`), holdings
  (`Blocked`, `Unvested`, primary `holdingStatus`, alternative `byStatus`), and the cross-check
  `Restricted Stock` of the holding by benefit type. The collapsed G&L is never read (B6).
- Header row: the first row carrying every required header of the view, matched case-insensitively.
  No match, or a missing sheet, rejects the view with the sheet or the headers named. No alias table.
- Cross-kind (W3): G&L `Vest Date FMV` is read on RS rows only, the `Purchase*` and `Adjusted Cost
  Basis` columns on ESPP rows only.
- Dates: `MM/DD/YYYY` and `DD-MON-YYYY` normalised to ISO, then `isIsoDate`; an unparseable date rejects
  the row. Money: a number, or text such as `$187.25`. Placeholders `--`, `NA`, empty → `null`.
- Price (§5.3): only the Blocked rows and the Unvested grant rows, one centime of agreement, else a
  conflict. `HoldingByBenefitType` is a quantity cross-check only.
- Sales (§4, §5.7): G&L lines are the sales. RSU event groups are compared per (grant, sale date) by
  sums within 1e-6. A group without G&L is a residual: derived-residual (pre-horizon, unique tranche),
  manual-price (post-horizon, unique tranche), otherwise unreconciled. A quantity gap is unreconciled.
  ESPP events are reconciled by date only and never merged into a lot.
- Horizon (W7): a sale dated before `horizonDate` goes to `soldShares`, on or after goes to `sales[]`.
- Rounding (§5.5): lot shares rounded to the nearest integer, never below 1 (a lot that falls below is
  rejected); `soldShares` rounded; a lot whose rounded `soldShares` exceeds its rounded shares is rejected and reported, never clamped (§5.5); each rounding change is a conflict.
- Realized gains (§5.9): one entry per year with a pre-horizon sale; `qualifiedGain` is the sum of
  (sale price − acquisition FMV) × shares; a year with an unpriced sale is incomplete with a null value,
  never a zero. `capitalGains` is a manual slot (manual-required on every year, blocking).
- attempt 9.6: `accountPricePerShare: Tracked<number>` (additive) carries the canonical account price (§5.3) for the assembler.

Not implemented in this slice (the contract does not carry them, or a later slice owns them):

- the D19 lot fields (`financialPerformance`, `lossRiskAbsent`, `performanceBudgetConsumed`): no slot in
  `ParsedRsuLot` / `ParsedEsppLot`; the lot assembly of §7.2 is a later slice;
- the lot assembly of §7.2 and the D19 `performanceBudgetConsumed` derivation (later slices).

Declared, not done (limits of this slice):

- the 1e-6 boundary of the remaining check is untested: only the over-sold case (110 against 100) and the
  within-tolerance case (100.0000005) are covered, not the exact edge (F8);
- a rejected lot's sales leave `sales[]` and `realizedGains`: a year whose only pre-horizon sale belonged to a
  rejected lot has no entry instead of an incomplete marker. It is reported as a rejection, never a silent
  zero; slice 3 may revisit (F10).

Read and decided by the mapper:

- Vest price priority (§5.1): Market Value at Release > G&L Vest Date FMV (RS rows) > Taxable Gain ÷
  tranche quantity (`Tax Withholding` rows) > manual-required.
- Duplicate headers (M3): a header twice on one record type with both columns populated is read only
  through `columnOverrides`. The key is `headerSignature(sheet, headers)` + `::` + the normalised header
  name (exported); the value is the column letter (`I`). An override naming none of the populated
  duplicates, or no override, leaves the field null (`manual-required` where tracked) and adds a conflict.
- `proposedDuplicateColumns(input)` (W4, §3 D, DEV-1): additive pure export next to the entry point. A header-only
  pass over the six `TABLE_OPENINGS` shared with the parsers (the holding pair for both workbooks), with empty
  overrides and a `Context.proposals` collector filled by `resolveDuplicates`; no lot is parsed and no conflict is
  emitted from it.
  Per duplicated header it maps `signature::name` to the LEFTMOST column populated in every ambiguous record, only
  when at least one record type has two populated columns and their populated sets intersect; otherwise nothing.
  A record with a single populated column is outside the rule. The proposal is never persisted and never changes the
  mapper's own reading: it is only an override the caller passes in (`withProposals`, USER WINS), shown as
  « à vérifier ». The letter conversion is local because importing `recognise` here would create a module cycle.
- Snapshot (§5.4): the identity of a holding view is its sorted `grant|unvested` list joined by `;`.
  `input.snapshot` must equal one identity; otherwise both views are rejected with a `snapshot` conflict
  naming the expected identities. The other view is reported per grant as `(chosen)` vs `(other)`.
- `dropped` is echoed into the result unchanged (W14).
- `rejected[]` convention (F9; the §7.1 type is kept): `view` names the family or the stage. A lot rejection
  has `view: "lot"`, `sheet` = the lot key, `rowNumber: 0`. A snapshot rejection has `view: "holding"`,
  `sheet: "holdingStatus, byStatus"`, `rowNumber: 0`. A row rejection has `sheet` = the sheet name and the
  real row number. Each parse stamps its admitted file's name on the entry as `fileName` (additive; absent
  for the view-level snapshot mismatch (etrade.ts:762), the post-parse G&L « no lot matches » reject
  (etrade.ts:1005) and the post-parse lot rounding (etrade.ts:1105, :1110) — they belong to no single file). The slice-3
  preview renders by `view` first; `rowNumber` 0 means no row.

Interpretations and assumptions (each cites its design line):

- Header names the design spells out (verified against the text only, not against a real export):
  `Plan Type`, `Quantity`, `Date Sold`, `Proceeds Per Share`, `Grant Number`, `Vest Date`, `Vest Date FMV`,
  `Purchase Date`, `Purchase Price`, `Adjusted Cost Basis Per Share`, `Purchase Date Fair Mkt. Value`,
  `Grant Date`, `Grant Date FMV` (§3, G&L paragraph); `Purchased Qty.`, `Purchase Date FMV`, `Tax Collection Shares`,
  `Contribution Source` (§3, BenefitHistory ESPP paragraph); `Granted Qty.`, `Vested Qty.`, `Blocked Qty.`, `Sellable Qty.` (§3, BenefitHistory RS and holding paragraphs);
  `Taxable Gain` (§3, BenefitHistory RS paragraph); `Event Type`, `Date`, `Qty. or Amount` (§3, BenefitHistory RS paragraph); `Release Date`,
  `First Sellable Date`, `Transferable Date`, `Est. Market Value`, `Unvested Qty.`, `Market Value at Release`
  (§3, holding paragraph).
- Header NOT in the design: `Record Type`. The design names the record types (`unexercisedgrant`, `Grant`,
  `Vest Schedule`, `Event`, `Purchase`, `ESPP STC`, the summary names) but no header for them. The mapper
  reads the column named `Record Type`; a different name rejects the view naming it.
- Inferred requirement, not in the design: the `Grant Number` header on the `Unvested` sheet. The design
  names the grant rows and the vest-schedule rows of that sheet (§3, holding paragraph) but not the join column; the
  mapper needs it to match a tranche to its holding row.
- Inferred requirement, not in the design: `Granted Qty.` on the `Restricted Stock` sheet of the holding by
  benefit type. The design names the grant rows (§3, benefit-type paragraph) but no quantity column; it is the cross-check input.
- Sale event spellings (§3, ESPP paragraph `SELL`; §3, RS paragraph `Shares granted|vested|released|sold`): accepted
  case-insensitively: `shares sold`, `sold`, `sell`. Other event types are ignored. A row of an accepted
  spelling without a valid date or quantity is rejected.
- G&L Summary row (§5.6): the record name `Summary` is read from `Record Type`; its quantity is read
  from `Quantity`. Its gain is read from `Ordinary Income Recognized` (the check-only column, §3 G&L
  paragraph). Verified by `etrade.integration.test.ts` on the sample (structure only): the column header is
  present, the Summary quantity is populated, but the Summary gain cell is EMPTY, so the gain control is
  skipped on the sample (§5.6), never guessed.
- G&L summary-type rows (`Summary`, `Totals`, any record ending in `total`) are never sales, whatever their
  Plan Type (§2, record types).
- Residual with no price and before the horizon: its year gets a realized entry marked incomplete
  (§5.9; a year with only such sales still gets an entry, never a silent gap).
- A post-horizon residual needs a unique tranche to be kept as a sale; otherwise it is unreconciled (§5.7).
- Sellable date (§5.2): `First Sellable Date` only. A tranche with no blocked row, or a blank `First Sellable Date`,
  has no mapper value: `manual-required`, and the assembler default applies (vest + 365 days RSU, purchase date ESPP).
  `Release Date` and `Transferable Date` are validated as headers and as cells but never feed the sellable date.
- Duplicate key (§2, value conflict rule): a second tranche with the same (grant, vest date) or a second purchase with the
  same date is refused with a conflict and a rejected row; the first row is kept.
- Rounding (§5.5): nearest integer, half up (100.5 to 101). A lot whose shares round below 1, or whose
  pre-horizon sales exceed its rounded shares, is rejected and reported.
- §5.6 controls, each a `checks[]` entry: G&L Summary quantity and gain (sum of the Sell rows); Overall Total
  of `Blocked` (sum of blocked rows) and of `Unvested` (sum of grant rows), both at one centime; per-tranche
  `within quantity` (sold ≤ quantity + 1e-6, W10); per-tranche `integer sum`, run only when every sale line of
  the tranche is integral; ESPP sell-to-cover; the grant tranche sums against the grant total; the event
  groups against the G&L groups; the ESPP FMV columns.
- slice-3 (attempt 9.2): `preHorizonSales` = the priced pre-horizon lines (`salePricePerShare.value !== null`) per lot in sale order (stable by date); unpriced pre-horizon residuals are excluded and stay in `residuals[]`. `soldBeforeHorizon` is unchanged and still counts them.
- slice-3 UI (attempt 9.3): the six header sets (`GL_HEADERS`, `ESPP_HEADERS`, `RS_HEADERS`, `BLOCKED_HEADERS`, `UNVESTED_HEADERS`, `BENEFIT_TYPE_HEADERS`) are exported for `recognise.ts`, and `holdingIdentities(input)` exposes the §5.4 snapshot identities for the snapshot selector. No mapping logic changed.
