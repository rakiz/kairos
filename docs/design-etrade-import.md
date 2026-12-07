# E*TRADE import — design (D12), rev 3

Status: slices 1–3 implemented (reader `src/io/xlsx.ts`, mapper `src/io/etrade.ts`, assembly `src/io/assemble.ts`, import view and commit UI, with tests); §9 visual QA of the import view pending · Date: 2026-11-28 · Scope: `src/io/xlsx.ts`, `src/io/etrade.ts`, import UI, tests
Contract: SPEC.md D12, D16, D7, D10, D11; types `src/types/domain.ts`; validation `src/engine/validate.ts`.
Data rule: `samples/etrade/` is git-ignored. This document cites column names, sheet names, record types, formats and join rules. Example values are fabricated. No client row, grant or amount is copied.

## 0. Rev 3 — round-2 review fixes

Revision counter (this document's own, stated once): rev 1 = first design; rev 2 = state after the round-1 review (orchestrator ledger "attempt 5.9", previously labelled "rev 5.9"); rev 3 = this state, after the round-2 review (ledger "attempt 6.2"). Ledger labels are not revision numbers.

Section numbering is stable from rev 3: a section keeps its number, and a new subsection takes the next free number under its parent. Rev 2 renumbered the domain-conflict list from §5.8 to §5.9. Code comments citing §5.8 for that list (`domain.ts:24`, `validate.md:3`, `arbitrations.test.md:3`) mean §5.9; the implementation slice corrects those comments, this document does not touch code.

Glossary of the older ids: B1–B8, M1–M7 and m1–m8 are round-1 findings; Q1–Q7 are arbitrations (§8); R9 is the no-extra-class rule of RULES.md; m-QP is the display-only rule for `Qualified Plan?`; m-selector is the column choice stored by header signature; m-casing is case-insensitive matching; m-CRC is the CRC-32 check; m-memory is the size cap; m-dates is the date-serial table; m1 is the raw-text reader. In the body, round-2 findings B1–B7 are written R2-B1 to R2-B7; W1–W15 and I1–I3 keep their ids; round-1 B1–B8 keep theirs.

Rev 3 change log (round-2 review, one line per finding):
- round-2 B1: prices only from price-capable rows; HoldingByBenefitType is cross-check only; snapshot identity = (grant, unvested quantity), price as a separate attribute (§5.3, §5.4).
- round-2 B2: event and G&L sales matched per (grant, sale date) group by sums; residuals are unmatched groups or quantity gaps (§4, §5.7).
- round-2 B3: integer invariant chain stated from HEAD; `soldShares` integrality guaranteed by the importer, not by the validator; rounding rule (§5.5).
- round-2 B4: `realizedGains` formula, year set, incomplete-year rule, blocking entry with acknowledgement (§5.9, §7.4).
- round-2 B5: imported lots read-only in the Phase 2 lot form; manual lots keep the hard-coded `availableFromDate` (§5.2).
- round-2 B6: USD lots importable and commitable with a flag, simulation gated until FX; `eurLots` limitation stated (§5.9, §10).
- round-2 B7: real-looking example values replaced by fabricated shapes; the §2 statement "example values are fabricated" is now true (§2, §7.3, §9).
- round-2 W1: `Est. Market Value ÷ Granted Qty.` excluded from prices (§5.3).
- round-2 W2: ESPP match pairs and tolerances named; the two G&L FMV columns cross-checked (§3, §4, §5.6).
- round-2 W3: cross-kind rule for G&L columns (§3, §5.1, §7.3).
- round-2 W4: unmatched ESPP event = unreconciled residual, never merged into a lot (§5.7).
- round-2 W5: raw fields versus `Tracked` fields; `proposal` slot; `manual-optional` status; explicit blocking list (§5.8, §7.1, §7.4).
- round-2 W6: D19 per-lot fields mapped (§5.8, §7.2).
- round-2 W7: `horizonStartYear` and the same-year boundary (§5.9, §7.1).
- round-2 W8: reader gaps closed: row number from `r`, central-directory sizes, optional parts, streamed size cap, date-format heuristic (§6).
- round-2 W9: summary rows matched case-insensitively with the extra rows named; duplicate-header count corrected to four sheet layouts (§2).
- round-2 W10: remaining-quantity rule and scope of the integer-sum control (§5.6).
- round-2 W11: view-family wording and roles of the nine files (§2).
- round-2 W12: `src/io/csv.ts` and `src/io/sheet.ts` removed from scope (header).
- round-2 W13: glossary of round-1 ids (§0).
- round-2 W14: `dropped` moved into the mapper input (§7.1).
- round-2 W15: numbering stability promise and the §5.8 to §5.9 mapping (§0).
- round-2 I1: money cells described as partly text, mostly numeric (§2).
- round-2 I2: sample observation on ESPP holdings moved from §5.8 to §10.
- round-2 I3: holding-sheet warning kept; same warning for the G&L other-kind columns (§3).
- Re-scope (already applied in HEAD 24aad58, verified): §5.2 and §9 mark the engine changes as applied, with current anchors; §7.1 result types completed for §7.2 (ESPP sellable date, residuals, realizedGains).
- slice-1 addendum (rev 3 kept, implementation review of attempt 7.1): §6 date serials — the time-only built-in ids 18–21 and 45–47 are not date formats, so a time cell stays numeric; the built-in date id list is adjusted, no rule is renumbered.
- slice-1 addendum (rev 3 kept, implementation review of attempt 7.1): §7.3 — the header row is located by scanning for the first row whose cells match the expected header set of the (sheet, record type); the first match wins, no match rejects the view naming the sheet.
- slice-1 addendum (rev 3 kept, reader fail-closed decisions, attempt 8.2): the reader refuses a zip64 archive and an encrypted member (`unsupported-zip`), a column beyond 16 383 (`malformed-xml`) and an empty `<v>` on a shared-string cell (`malformed-xml`); a serial below 1 (1900 epoch) or below 0 (1904 epoch) is `null`; the phonetic runs (`<rPh>`) are skipped. Recorded in `src/io/xlsx.md`.
- slice-3 addendum (attempt 9.6): §7.4.7c capitalGains is blocking on every past-sale year; the mapper's `accountPricePerShare` (§7.1, §5.3) feeds the assembler; file recognition is decided per file (benefit view = ESPP + Restricted Stock sheets; the collapsed variants are dropped as subset-of-expanded; the collapsed G&L is kept as cross-check, never read).
- slice-3 addendum (attempt 9.5): §7.4.7c incomplete years collect manual qualifiedGain + capitalGains — the domain requires both finite (validate), the importer cannot compute them without a sale price.
> *SUPERSEDED (2026-11-30) : see docs/design-import-completion-ux.md §11 — defaults + notice replace forced acceptance/manual entry for capitalGains and the discount proposal.*
- slice-3 addendum: EtradeImportResult carries preHorizonSales — the priced pre-horizon sale lines in sale order — so §5.8's performanceBudgetConsumed derivation is implementable (§7.2); unpriced residuals stay in residuals[].
- slice-2 addendum (attempt 8.3, narrowed in 8.4): `Discount Percent` (§3, BenefitHistory ESPP paragraph) is informative-only and has no slot in the §7.1 result types, so no mapped field carries a percentage. The §9 percent shape (`15%`) is NOT exercised: `parseNumber` rejects it and no test carries it. The §9 parsing bullet is narrowed to the reachable shapes: `$`-prefixed text with a thousands separator, and `--` placeholders.

## 1. Goal

A CGP drops the E*TRADE XLSX exports of one client. The importer produces typed `RsuLot` and `EsppLot` objects, the sales already made before the horizon, the vesting calendar and a list of checks. Each field is `imported`, `derived`, `manual-required` or `manual-optional` (§7.1). Manual fields are completed in the UI before commit. Nothing leaves the browser.

Out of scope: tax computation, FX fetching (D11 Phase 2 task), generic CSV columns of other brokers.

## 2. Inputs

Nine files in four view families: five expanded files (the primary file of each family, plus `ByStatus_expanded`, an alternative holdings snapshot) and four collapsed variants. The UI recognises all nine by header signature (§7.4, step 1). Per family, the expanded variant is the primary source; collapsed variants are dropped (subset of the expanded one) except G&L collapsed, kept as a cross-check (B6).

| Family | Files | Role |
|---|---|---|
| G&L | `G&L_Expanded` (primary), `G&L_Collapsed` (cross-check only) | Sale price, vest FMV, ESPP purchase FMV, sale dates |
| BenefitHistory | `BenefitHistory` (primary), `BenefitHistory - collapsed` (dropped) | ESPP purchases, RSU grants, vest schedule, event log |
| Holding by status | `HoldingByStatus_expanded` (primary), `HoldingByStatus_collapsed` (dropped) | Blocked and unvested holdings |
| Holding by benefit type | `HoldingByBenefitType_expanded` (primary), `..._collapsed` (dropped) | Grant summary, sellable and blocked quantities |
| Holding by status, second snapshot | `ByStatus_expanded` (same layout as the holding family) | Alternative holdings snapshot, see §5.4 |

Dropped variants (`BenefitHistory - collapsed`, `HoldingByStatus_collapsed`, `HoldingByBenefitType_collapsed`) are reported in the preview with the reason `subset-of-expanded`. Deduplication is by key (grant, vest date, quantity, price). A value conflict between two kept sources is reported, never silently overwritten.

Format facts the readers and mappers must handle:
- Dates are text in two coexisting formats: `MM/DD/YYYY` and `DD-MON-YYYY` (upper-case English month). The same day can appear in both (G&L and BenefitHistory ESPP purchase dates). Normalise to ISO before any join.
- Money and quantity cells: some money cells are currency-prefixed text (e.g. `$187.25`), most are plain numbers under a currency number format. The reader returns the raw cell (m1: text stays text, numbers stay numbers); the mapper parses both. Percentages (`15%`) are text.
- Placeholders `--`, `NA`, empty string → `null`, never `0` or a date.
- Rows are sparse: many rows omit empty cells, so columns must be placed by the cell `r` attribute (B7). Row numbers in the sample are contiguous.
- Record types: `Grant`, `Vest Schedule`, `Tax Withholding`, `Event`, `Sellable Shares`, `Purchase`, and `unexercisedgrant` (lower case) in the blocked sheets. Record types and header names are matched case-insensitively (m-casing). Summary rows are never data and are matched case-insensitively: `Summary`, `Totals`, `Overall Total`, `Options Total`, `SARS Total`, `Shares Blocked total` (lower-case `t`), and any record type ending in `total`.
- Column letters differ across views for the same header. Mapping is by header name within (sheet, record type), never by letter; header names are matched case-insensitively.
- Duplicate header names exist in four sheet layouts: BenefitHistory `Restricted Stock` (6 duplicated names), HoldingByStatus `Blocked` (3) and `Unvested` (5) (`ByStatus_expanded` repeats both), and HoldingByBenefitType `Restricted Stock` (7). Examples: `Vested Qty.`, `Blocked Qty.`, `Vest Date`, `Granted Qty.`, `Type`. In the sample no duplicate is populated twice within one record type. Rule for other exports (M3): if two columns with the same name are both populated for the same record type, the mapping is ambiguous and goes to the manual selector (§7.4). Resolution is by user choice, never by position.
> *AMENDED (2026-12-07, rev 2.1) : see docs/design-import-ux-redesign.md §3 D — the mapper follows the leftmost-common-column proposal when no user override exists (DEV-1); "resolution by user choice, never by position" is amended for that case.*
- No RSU qualification value anywhere: G&L `Qualified Plan?` is empty. BenefitHistory `Qualified Plan?` carries `Qualified` for ESPP only. Both are displayed, never used as the lot's isQualified (m-QP).
- No formulas, no merged cells. Shared strings are used; the zip members are deflated.

## 3. Field mapping

Notation: `G` imported, `D` derived, `M` manual-required. Mapping is by header in scope (§2).

**G&L_Expanded (sales, price source).** Every G&L column is meaningful only on rows of its own `Plan Type` (W3). Other-kind rows hold placeholders: `Vest Date FMV` is populated on ALL ESPP rows (their `Vest Date` is `--`); `Purchase Price` and `Purchase Date Fair Mkt. Value` are populated on ALL RS rows (zero there); `Adjusted Cost Basis Per Share` on RS rows is the RSU basis, never an ESPP price. Same warning as for the holding sheets (I3): the header name does not give the meaning on the other kind's rows. `Quantity` → sale shares (G, per line, §5.5). `Date Sold` → sale date (G). `Proceeds Per Share` → sale price (G, USD). `Total Proceeds` → reconciliation only. `Grant Number` + `Vest Date` → tranche key (G, RS rows; grant is `--` for ESPP). `Vest Date FMV` → RSU vest price (G, RS rows only). `Ordinary Income Recognized` → raw income, check only (G). `Plan Type` (`RS` / `ESPP`) → kind (G). `Purchase Date` + `Purchase Price` → ESPP key (G, ESPP rows). `Adjusted Cost Basis Per Share` → ESPP market value at purchase, most precise G&L column (G, ESPP rows; W2). `Purchase Date Fair Mkt. Value` → ESPP market value at purchase, second G&L column, checked against the first (§5.6; W2). `Grant Date` + `Grant Date FMV` → ESPP offering-start FMV (G, ESPP rows). `Disposition Type` → information (G). `Qualified Plan?` → displayed only (G, empty). Wash-sale columns ignored. `Capital Gains Status` is `Short`/`Long` here and `Short Term`/`Long Term` in the collapsed view (normalise).

**BenefitHistory, `ESPP`.** `Purchase` rows: `Purchase Date` (DD-MON-YYYY) → purchase date (G); `Purchase Price` → price, fallback when G&L has no match (G); `Purchased Qty.` → shares (G, gross); `Tax Collection Shares` → sell-to-cover quantity, checked against G&L `ESPP STC` rows (G); `Purchase Date FMV` (`$` text) → FMV fallback (G); `Grant Date FMV` → offering-start FMV (G); `Discount Percent` → informative (G); `Contribution Source` = `Employee Contribution` → discountTaxedViaPayroll (D, default true, Q6); `Qualified Plan?` → displayed only (G); `Sellable Qty.`, `Blocked Qty.` → current holding (G). `Event` rows: sale quantities and dates (`SELL`) for ESPP and RSU (B1).

**BenefitHistory, `Restricted Stock`.** `Grant` rows: `Grant Number`, `Grant Date` (DD-MON-YYYY), `Granted Qty.`, `Vested Qty.`, `Blocked Qty.`, `Sellable Qty.` (G, grant summary, check only). `Vest Schedule` rows: `Vest Period` (tranche), `Vest Date` (MM/DD/YYYY), `Granted Qty.` (tranche quantity), `Vested Qty.`, `Released Qty` (G). `Tax Withholding`: `Taxable Gain` = tranche quantity × vest FMV, a check (G). `Event` rows: `Date`, `Event Type` (`Shares granted|vested|released|sold`), `Qty. or Amount` (B1: sale quantity and date source for RSU).

**HoldingByStatus / ByStatus.** `Blocked` sheet (record `unexercisedgrant`): `Grant Number`, `Vest Date` (DD-MON-YYYY, duplicate header, resolved by §2 rule), `Release Date`, `First Sellable Date`, `Transferable Date` (`--` or date), `Blocked Qty.`, `Blocked Type` (G). `Purchase Date FMV` here holds the vest-date FMV despite its name (G). `Overall Total` row: value control (§5.6). `Unvested` sheet: `Grant` rows: `Grant Date`, `Next Vest Date`, `Est. Market Value`, `Unvested Qty.` (G, feed §5.3). `Vest Schedule` rows: tranche `Vest Date` (MM/DD/YYYY), `Granted Qty.`, `Unvested Qty.` (unvested when > 0), `Market Value at Release` (vest price when vested; `0` when unvested is not a price) (G).

**HoldingByBenefitType, `Restricted Stock`.** `Grant` and `Sellable Shares` rows: quantities and release dates. Cross-check only. Its `Est. Market Value` covers the whole grant (vested shares at vest FMV, unvested at the current price), so it is not a price source (R2-B1, §5.3).

## 4. Join keys

| Join | Left | Right | Key | Rule |
|---|---|---|---|---|
| Event sales ↔ G&L sales | BenefitHistory `Event` `Shares sold` (RSU) | G&L RSU rows | (grant, normalised sale date) group; compare SUMS of quantity within 1e-6 | Matched group: price from its G&L lines. Unmatched group or quantity gap: §5.7 (R2-B2) |
| ESPP sales ↔ purchases | G&L ESPP rows | BenefitHistory `Purchase` rows | `Purchase Date` (ISO) equal, and price: G&L `Purchase Price` ↔ BH `Purchase Price` within 0.001; FMV: G&L `Adjusted Cost Basis Per Share` (preferred) and `Purchase Date Fair Mkt. Value` ↔ BH `Purchase Date FMV` within 0.01 (BH is two-decimal) | Precision from G&L (M5); the two G&L FMV columns are checked against each other (§5.6) |
| Sell-to-cover | G&L `ESPP STC` rows | purchase `Tax Collection Shares` | (purchase date, quantity) | Counted once; these rows have no Event row |
| Tranche ↔ vest schedule | sale or holding row | Vest Schedule | (grant, normalised vest date) | Sums per tranche are reconciliation checks (§5.6) |
| Holding ↔ BenefitHistory | Blocked / Unvested rows | BenefitHistory Restricted Stock | (grant, vest date) | One lot, several sources |
| Blocked sheet ↔ tranches | Blocked rows (`Blocked` sheet, M4) | Vest Schedule | (grant, vest date) | Included in the join set |

Dates are parsed by a strict regex, then `isIsoDate` (src/util/guards.ts). An unparseable date rejects the row.

## 5. Derivations and checks

### 5.1 vestPricePerShare (RSU)

Priority: (1) `Market Value at Release` of the tranche (holding sheets, vested tranches); (2) `Vest Date FMV` of a G&L row with `Plan Type` = `RS` on the same (grant, vest date); ESPP rows are never a source (W3); (3) `Taxable Gain` ÷ tranche quantity; (4) none → `manual-required`. Unvested tranches have no vest price yet: `proposal` = canonical account price (§5.3), `value` empty, blocking until accepted or edited (§7.4, item 7b). The three sources agreed on every vested tranche checked during design; disagreement above one centime per share is a reconciliation warning.
> *SUPERSEDED (2026-11-30) : see docs/design-import-completion-ux.md §11 — defaults + notice replace forced acceptance/manual entry for vestPricePerShare.*

### 5.2 Availability and vesting year (B3, R2-B5, Q2) — amended 2026-11-30: sellable chain

Two dates, two roles:
- `availableFromDate` = the date the shares become sellable. Importer precedence: `First Sellable Date` only (populated → imported; blank → no mapper value, the assembler default applies: vest + 365 days for RSU, purchase date for ESPP, design-import-completion-ux §13). `Release Date` is not a sellable fact: on the real Blocked sheets it equals the vest date on 25/25 still-blocked rows (gap 0). Data basis: design-runway.md §2.1 (First Sellable = vest + 365 on 29 of 29 populated tranches, 15 + 14; blanks 10 + 17). `Transferable Date` is not in the chain.
- The income year is keyed on the acquisition date, never on `availableFromDate`: `acquisitionYear` = year of `vestDate` (RSU) or `purchaseDate` (ESPP).

Still in the code (unchanged by the sellable amendment):
- `validate.ts:31–33` (`lotDates`): `availableFromDate` is checked as an ISO date only. The equality with the vest or purchase date was removed in 24aad58 (HEAD), for both kinds.
- `validate.ts:118`: a sale before `availableFromDate` is still rejected.
- `year.ts:20–22` (`acquisitionYear`): income year = vest or purchase year; used at `year.ts:58`.
- `simulate.ts:35–43` (`horizonOf`): lot years are `acquisitionYear`, sale years are sale dates, the horizon starts at `horizonStartYear`.
- `validate.ts:99–105` (`validateHorizon`): `horizonStartYear` is an integer and no sale may fall in an earlier year.

Phase 2 lot form (R2-B5, user decision): imported lots are READ-ONLY in the lot form. Their `availableFromDate` is not editable in this wave, and no new LotForm field is added; a later task adds an editable sellable date. A manually created lot keeps the current behaviour, verified in `LotForm.tsx:113` and `:126`: `availableFromDate` = vest date (RSU) or purchase date (ESPP), hard-coded.

The precedence rule above is an importer rule (§7.2), not an engine rule.

### 5.3 Canonical account price (B4, R2-B1, W1)

The price is taken only from price-capable rows, per snapshot:
- `Blocked` sheet rows (`unexercisedgrant`): `Est. Market Value` ÷ `Blocked Qty.`.
- `Unvested` sheet `Grant` rows: `Est. Market Value` ÷ `Unvested Qty.`.

Not price sources:
- `Est. Market Value` ÷ `Granted Qty.`: mixes a vest-time valuation with a current one (W1).
- Any `HoldingByBenefitType` grant row: its `Est. Market Value` covers the whole grant (vested shares at vest FMV, unvested at the current price), so the ratio is not a price (R2-B1; several times off in the sample). `HoldingByBenefitType` is a cross-check for quantities only.

Rule: the price-capable rows of one snapshot must imply one price within one centime; a disagreement is a warning. The canonical price applies to ALL lots of the issuer, with status `derived`, stored with the snapshot identity (§5.4) and its date. Never presented as a live price.

### 5.4 Snapshot identity (Q4, R2-B1)

A snapshot's identity is its holdings content: the sorted list of (grant number, unvested quantity) over the grants whose unvested quantity is above zero. Nothing else enters the signature. The implied price is a separate attribute of the snapshot, not part of its identity. File creation dates are hints only.

In the sample, `HoldingByStatus_expanded` and `HoldingByBenefitType_expanded` carry the same grants with the same unvested quantities and form one snapshot, although the benefit-type rows are valued differently. `ByStatus_expanded` differs in grants and quantities and is a second snapshot. The user chooses one; no merge; the other is reported with per-grant differences.

### 5.5 Sales per line and the integer invariant chain (B2, R2-B3, Q7)

Sale lines are kept one per row, each with its own quantity: finite and > 0, precision 1e-6. Fractional sale lines are normal (the tranche rule is in §5.6).

Invariant chain, stated from HEAD (R2-B3). The earlier claim that the lot-level integer checks are unchanged is incomplete. `validate.ts:55` enforces integer `shares` ≥ 1. `validate.ts:56` checks only `Number.isFinite(soldShares)` and `0 ≤ soldShares ≤ shares`: there is no integer check on `soldShares`, while the type contract `domain.ts:21` declares it an integer.
1. Lot `shares`: integer ≥ 1 (validator `validate.ts:55`, enforced).
2. Lot `soldShares`: integer, 0 ≤ soldShares ≤ shares (contract `domain.ts:21`; the range is validated at `validate.ts:56`; the integer part is NOT validated and is guaranteed by the importer).
3. Sale `shares`: finite > 0 (validator `validate.ts:116`; the 1e-6 tolerance is a reconciliation rule, §5.6).

Importer rounding, before commit (defensive: the sample has no fractional lot-level quantity): nearest integer; never below 1; rounded `soldShares` never above rounded `shares`. Original and rounded values are shown in the preview with a flag and written to the import report; the user confirms; never silent. A sum mismatch created by the rounding is a §5.6 warning. If a lot cannot satisfy the chain after rounding, it is rejected and reported.

### 5.6 Reconciliation (never blocking)

- G&L `Summary` quantity and gain = sum of `Sell` rows (exact in the sample).
- `Overall Total` of each sheet = sum of the `Est. Market Value` of its rows (M1): `Blocked` total = Σ blocked rows, `Unvested` total = Σ grant rows. This is a market-value control, not a quantity control.
- Grant `Granted Qty.` = Σ tranche quantities (BenefitHistory).
- Per tranche (W10, authoritative rule): remaining = tranche quantity − Σ sale lines, tolerance 1e-6. A tranche sold in fractional pieces has a fractional sum; that is expected.
- Integer-sum control: applies only when every sale line of the tranche is integral; then Σ must be an integer within 1e-6, else a warning. If any line is fractional, the integer check does not apply and only the remaining check runs.
- Events against G&L per (grant, sale date) group: Σ quantities equal within 1e-6, else a quantity-gap warning (§5.7).
- ESPP: `Adjusted Cost Basis Per Share` and `Purchase Date Fair Mkt. Value` on the same G&L ESPP row agree within 0.01 (W2); a disagreement is a warning and the six-decimal column is kept.
- Price-capable rows of one snapshot imply one price within one centime (§5.3).

Each check returns `{name, expected, actual, ok}`. Failures appear in the preview; acknowledgement needed, no import block.

### 5.7 Residuals and unmatched events (B1, R2-B2, W4)

Matching is by group, not by line (R2-B2). RSU event `Shares sold` rows and G&L RSU sale lines are grouped by (grant, normalised sale date), and the quantity sums are compared within 1e-6. Split sales put several rows in one group on either side; a line-by-line match would invent unmatched events. Outcomes per group:
- Matched (sums equal): the price comes from the G&L lines of the group.
- Event group with no G&L group: RSU residual. Quantity known, price unknown. Assigned to a tranche only when unique: exactly one tranche of that grant has remaining held quantity equal to the residual. Before the horizon, a uniquely assigned residual is `derived-residual`: added to that tranche's `soldShares`, no price needed, flagged in the preview, never recreated as a held lot. Otherwise `unreconciled`.
- Same group, quantity gap (sums differ): the gap quantity is reported as `unreconciled`, with a warning. Not a per-line phantom.
- Residual on or after the horizon: the sale is kept with price `manual-required`, blocking commit (`manual-price`).
> *SUPERSEDED (2026-11-30) : see docs/design-import-completion-ux.md §11 — defaults + notice replace forced acceptance/manual entry for the post-horizon residual sale price.*
- Unmatched ESPP event: the event carries only a date and a quantity (no purchase date, no lot key). It is an `unreconciled` residual: reported and acknowledged, never merged into a lot, never counted in `soldShares`.
- ESPP sell-to-cover rows are the opposite case: present in G&L, absent from the event log, classified as sell-to-cover (§4).

The sample contains both kinds of residual (an RSU event group without a G&L group, and ESPP sales in the event log without a G&L line). Counts are not repeated here.

### 5.8 Fields with no source

> *SUPERSEDED (2026-11-30) : see docs/design-import-completion-ux.md §11 — defaults + notice replace forced acceptance/manual entry for isQualified.*
| Field | Status | Why |
|---|---|---|
| `RsuLot.isQualified` | M per grant, blocking | Not in any view (Q1) |
| `holder` | manual-optional | Not exported; informative in Phase 1 (`domain.ts:15`) |
| `label` | D | Grant number (RSU) or purchase date (ESPP) |
| `currency` | D = `USD`, flagged | Q5/R2-B6: importable and commitable; simulation gated (§5.9) |
| `ageDate`, `plannedSaleYear`, RSU `purchasePricePerShare` | manual-optional (may stay null) | Not exported, inert in Phase 1 |
| `financialPerformance` | declared-absent → manual-optional | Not exported; null → engine default = acquisition gain (H20, `domain.ts:27`) (W6) |
| `lossRiskAbsent` | declared-absent → manual-optional | Not exported; absent → false (`domain.ts:31`) (W6) |
| `performanceBudgetConsumed` | derived | From the priced pre-horizon sales by the D19 split (`cession.ts:34–35`, `domain.ts:29`); `manual-required` where a pre-horizon sale price is a residual (W6) |
| `esppExcludedFromGrossIncome` | D | From `discountTaxedViaPayroll` |
| `realizedGains` | D per past sale year; incomplete year → blocking manual entry | Formula, year set and residual rule in §5.9; acknowledgement in §7.4 (R2-B4) |
| Future vest price (unvested) | manual-required, with proposal | Unknown until vest; `proposal` = account price (§5.3) (W5) |
| ClientContext fields | manual-required for simulation, not for commit | Client data, never derived (§7.2) |

### 5.9 Domain conflicts to implement

- `realizedGains: RealizedGains[]` (Q3), one entry per past sale year. Year set: each calendar year with pre-horizon sales that have a price. A year with no pre-horizon sale has no entry, which is correct (no gain), not a gap.
- Formula, qualified part (R2-B4): `qualifiedGain(Y)` = Σ over the priced sale lines of year Y of (sale price − acquisition FMV) × shares, where the acquisition FMV is the vest FMV for RSU (§5.1) and the market value at purchase for ESPP (§3). Amounts in USD with the currency flag (R2-B6). `capitalGains(Y)` has no formula in this revision: it is a manual slot in §7.4 (open item §8c).
- Incomplete-year rule (R2-B4): if a pre-horizon sale of year Y has no price (§5.7), year Y is INCOMPLETE. The import then requires a manual entry for Y with an explicit acknowledgement (§7.4). A silent zero is forbidden.
- Horizon boundary (W7): `horizonStartYear` = year of `horizonDate` (integer, `api.ts:19`; `validate.ts:100–105` rejects a sale in an earlier year). A sale dated before `horizonDate`, even in the horizon year, goes to the lot's `soldShares`; a sale on or after `horizonDate` goes to `sales[]`. Open item §8d covers the horizon-year part of `realizedGains`.
- `soldBeforeHorizon` (D16): as above, for RSU and ESPP alike.
- USD (R2-B6, Q5): USD lots ARE importable and commitable with a visible flag. The UI marks them "non simulable tant que non converti"; the simulation is blocked for non-EUR lots until the FX step (wave 4). Known limitation, not correct behaviour: `src/engine/portfolio.ts:11–14` (`eurLots`) silently drops non-EUR lots from the concentration totals. The printable sheet must surface the excluded USD lots and their count.
- D10 default: `discountTaxedViaPayroll = true` for `Employee Contribution` (Q6).

## 6. Reader — `src/io/xlsx.ts`

No runtime dependency. Platform APIs: `DecompressionStream("deflate-raw")`, `DOMParser`.

```ts
export type XlsxErrorKind = "not-a-zip" | "unsupported-zip" | "missing-part" | "bad-checksum" | "too-large" | "unsupported-browser" | "malformed-xml";
export class XlsxError extends Error { constructor(readonly kind: XlsxErrorKind, readonly path: string, message: string) { super(message); } } // the only class (R9)
export type XlsxCell = string | number | boolean | null;   // raw: text stays text; null = absent cell
export interface XlsxWorkbook { sheets: { name: string; rows: { rowNumber: number; cells: XlsxCell[] }[] }[]; }
export function readXlsx(bytes: Uint8Array): Promise<XlsxWorkbook>; // throws XlsxError
```

Rules:
- Zip: end-of-central-directory search (signature `0x06054b50`) within the last 65 557 bytes. Sizes (compressed and uncompressed), method and local-header offset come from the CENTRAL directory (`0x02014b50`) only. Local headers may carry zeros when the data-descriptor bit is set (W8b); they are read only for the name and extra-field lengths. Methods 0 and 8 only (`unsupported-zip` otherwise).
- Size cap (W8d, m-memory): a compressed member above 20 MB, from the central directory, → `too-large` before inflating. The inflated output is counted WHILE inflating and the stream is aborted above 20 MB → `too-large`. The sheet is parsed as one DOM; the cap protects the tab.
- CRC-32 of each inflated member against the central-directory value (m-CRC) → `bad-checksum`.
- Inflate support checked first (`"DecompressionStream" in globalThis`, constructor in try) → `unsupported-browser`.
- XML (B8): the decoded text is searched for `<!DOCTYPE` and `<!ENTITY` before `DOMParser` runs; a hit → `malformed-xml`. After parsing, a `parsererror` node → `malformed-xml` with the part name.
- Row numbers (W8a): from the `<row r>` attribute, not from the array index. `rowNumber` is the source row.
- Cell placement (B7): the column comes from the cell `r` attribute (letters → 0-based index); absent cells are `null`; each row is densified to its last present column. Tests include a middle-hole row.
- Cell types: `s` (shared string, all `t` runs joined), `inlineStr` (`is/t`), `str`, `b`, `e` (→ `null`), `n` or absent (number from raw text).
- Optional parts (W8c): `xl/sharedStrings.xml` is optional. Absent and no `s` cell → nothing happens. An `s` cell referencing it while absent → `missing-part` (path `xl/sharedStrings.xml`). An index outside the table → `malformed-xml`. `xl/styles.xml` is optional: absent → no style lookup, no date conversion, numeric cells stay numbers.
- Date serials (m-dates, W8e): when the cell style (`s` → `cellXfs` → `numFmtId`) is a date format, the serial becomes ISO `yyyy-mm-dd`. Built-in date ids: 14–17, 22, 27–36, 50–58. The time-only ids 18–21 and 45–47 are NOT date formats: a time cell such as 0.5 stays numeric, never becomes a date. A custom format is a date format iff it contains `y` or `d` outside quotes and brackets, or contains `m` with no `h`, `s` or elapsed-time token (`[h]`, `[m]`, `[s]`) outside quotes. So `hh:mm:ss`, `mm:ss` and `[h]:mm` are not date formats. Serial conversion applies the 1900 leap bug as Excel does (serial 60 is an invalid date → `null`). The 1904 epoch is used only when `workbookPr date1904="1"`.
- Sheets: `workbook.xml` names and `r:id`, resolved through `workbook.xml.rels` (absolute or relative targets).
- The reader never raises for a missing sheet name: the mapper does (M7).

## 7. Mapper and preview — `src/io/etrade.ts`

### 7.1 Input and output

```ts
export type FieldStatus = "imported" | "derived" | "derived-residual" | "unreconciled" | "manual-required" | "manual-optional";
// value: the field as committed. proposal: a suggestion shown to the user, never committed without acceptance (W5).
// SUPERSEDED (2026-11-30) : see docs/design-import-completion-ux.md §11 — defaults + notice replace forced acceptance/manual entry for the mapper proposals (vest price, discount); a proposal is applied as propose.
export interface Tracked<T> { value: T | null; proposal: T | null; status: FieldStatus; source: string; } // source e.g. "G&L_Expanded!Vest Date FMV"
export interface EtradeInput {                     // parsed workbooks, keyed by family; the mapper reads no file
  gl?: XlsxWorkbook; glCollapsed?: XlsxWorkbook;
  benefit?: XlsxWorkbook; holdingStatus?: XlsxWorkbook; holdingBenefitType?: XlsxWorkbook; byStatus?: XlsxWorkbook;
  dropped: { file: string; reason: "subset-of-expanded" | "cross-check-only" }[]; // W14: set by file recognition in the UI (§7.4, step 1), echoed by the mapper
  snapshot: string;            // snapshot identity chosen by the user (§5.4)
  horizonDate: string;         // ISO; passed in, never read from the clock
  columnOverrides: Record<string, string>;  // key = header signature of the file, value = chosen column per field (m-selector)
}
export interface ParsedRsuLot { grantNumber: string; vestDate: string; shares: number; soldBeforeHorizon: number; sellableFromDate: Tracked<string>; vestPricePerShare: Tracked<number>; grantDate: Tracked<string>; currentPricePerShare: Tracked<number>; isQualified: Tracked<boolean>; status: "vested" | "unvested"; }
export interface ParsedEsppLot { purchaseDate: string; shares: number; soldBeforeHorizon: number; sellableFromDate: Tracked<string>; purchasePricePerShare: Tracked<number>; marketValueAtPurchasePerShare: Tracked<number>; offeringStartFmv: Tracked<number>; discountTaxedViaPayroll: Tracked<boolean>; }
export interface EtradeImportResult {
  horizonStartYear: number;    // = year of horizonDate (W7)
  accountPricePerShare: Tracked<number>;  // canonical account price (§5.3), attempt 9.6
  rsuLots: ParsedRsuLot[]; esppLots: ParsedEsppLot[];
  sales: { lotKey: string; saleDate: string; shares: number; salePricePerShare: Tracked<number>; }[];
  preHorizonSales: { lotKey: string; saleDate: string; shares: number; salePricePerShare: Tracked<number>; }[];
  residuals: { kind: "derived-residual" | "unreconciled" | "manual-price"; grantNumber: string; saleDate: string; quantity: number; }[];
  realizedGains: { year: number; qualifiedGain: Tracked<number>; capitalGains: Tracked<number>; complete: boolean; }[];
  rejected: { view: string; sheet: string; rowNumber: number; reason: string }[];
  checks: { name: string; expected: number; actual: number; ok: boolean }[];
  conflicts: { subject: string; detail: string }[];
}
export function mapEtradeWorkbooks(input: EtradeInput): EtradeImportResult; // deterministic over its arguments
```

Pure over its arguments: no file access, no clock, no DOM. The UI layer reads and recognises the files, then passes the workbooks and the `dropped` list in. Raw fields (grant number, dates, shares, `soldBeforeHorizon`) are not `Tracked`; they are identified by their row reference in the preview (W5).

### 7.2 Lot assembly: ParsedRsuLot → RsuLot, ParsedEsppLot → EsppLot

RsuLot (`domain.ts`): `id` = `${grantNumber}:${vestDate}`. `label` = grant number. `holder` = manual-optional. `currency` = `USD` with flag. `shares` = tranche quantity (integer after §5.5 rounding). `soldShares` = `soldBeforeHorizon` (includes the uniquely assigned `derived-residual`s, §5.7). `availableFromDate` = `sellableFromDate` (§5.2 precedence; unknown → `manual-required`, blocking). `kind` = `RSU`. `status` from the unvested quantity. `isQualified` = manual per grant (blocking). `grantDate`, `vestDate`. `ageDate` = null (manual-optional). `purchasePricePerShare` = null (inert). `plannedSaleYear` = null (inert). `vestPricePerShare` (§5.1; unvested: `proposal` = account price, blocking until accepted or edited). `currentPricePerShare` = canonical account price (§5.3, `derived`). D19 fields (W6): `financialPerformance` = null (declared-absent, engine default); `lossRiskAbsent` = false (declared-absent); `performanceBudgetConsumed` = derived from the priced pre-horizon sales (D19 split), `manual-required` where a pre-horizon sale price is a residual.
> *SUPERSEDED (2026-11-30) : see docs/design-import-completion-ux.md §11 — defaults + notice replace forced acceptance/manual entry for isQualified, vestPricePerShare, availableFromDate, discount.*

EsppLot: `id` = `ESPP:${purchaseDate}`, `label` = purchase date text, `holder` (manual-optional), `currency` (USD flag), `shares` = purchased quantity, `soldShares` = `soldBeforeHorizon`, `availableFromDate` = `sellableFromDate` (§5.2 precedence, blackout-aware; not `purchaseDate`), `kind` = `ESPP`, `purchaseDate`, `purchasePricePerShare` and `marketValueAtPurchasePerShare` (G&L precision, M5), `offeringStartFmv`, `discountTaxedViaPayroll` (D, Q6), `currentPricePerShare` = account price. D19 fields as for RSU.

ClientContext (`domain.ts`), the seven manual fields of the completion form: `filingStatus`, `householdParts`, `annualGrossIncome`, `otherInvestableAssets`, `expectedStockGrowthPct`, `yields` (`securePct`, `mediumPct`, `riskyPct`), `capitalGainsOptionByYear` (PFU or BAREME per tax year). Derived: `esppExcludedFromGrossIncome`, `realizedGains` (§5.9). Nothing in ClientContext is derived from client-unknown data. The seven fields are required before a simulation, not before the commit of the lots.

### 7.3 Rules

- Header resolution by (sheet, record type, header), header names matched case-insensitively. The header ROW is located, not assumed: the exports carry metadata and summary rows before it (row 3 on the real G&L exports), so the mapper scans the rows for the first one whose cells match the expected header set of the (sheet, record type); the first match wins, and no match rejects the view naming the sheet. A missing optional column makes its field `manual-optional` or `manual-required` per §5.8. A missing required column rejects the view and names the header. A duplicate header populated within one record type → manual selector (M3), never by position.
- Cross-kind rule (W3): a G&L column is read only on rows of its own `Plan Type` (§3). ESPP-only columns are never read on RS rows, and `Vest Date FMV` is never read on ESPP rows.
- A sheet name missing from a view is a mapper error (M7): the view is rejected with the expected name, the other views continue.
- A row that cannot yield its required fields is a `RejectedRow` with the row number.
- Matching, residuals and dedupe as §4 and §5.7.
- M5 precision: ESPP values come from G&L (`Adjusted Cost Basis Per Share` first, then `Purchase Date Fair Mkt. Value`) when the purchase matches §4; the BenefitHistory `Purchase Date FMV` text is the fallback. Shape example, fabricated: G&L `187.250013` (six decimals) against BenefitHistory `$187.25` (two decimals).
- Every `Tracked` field carries its `source`; raw fields are identified by row reference (W5).

### 7.4 Preview and commit

1. Per-field import: three fields, each with its own drop target. G&L étendu (required, one file), Historique des avantages (required, one file), Instantané de détention (optional; up to 2 holding files, Blocked and Unvested, assigned principal then alternatif by name, plus at most 1 benefit-type cross-check). Each file is recognised by its header signature, not its name (§2), then admitted to a field by the field gate (`fieldAccepts`). A file the field does not accept is shown with its reason and never enters the mapper input, and is never routed to another field: an unreadable file, an unknown file (« Format non reconnu »), a file of another family (named by the view it looks like), a collapsed variant (dropped with its reason: subset-of-expanded, or the collapsed G&L, cross-check-only). There is no manual view selector. A new admitted G&L or benefit file replaces the previous one (latest wins). The privacy notice is shown once on the screen. A « cas type » action loads the demo dossier (replaced only after confirmation when lots exist). The `dropped` list of the mapper input is empty in the view, because set-aside files are rejected before the mapper.
2. Per view: sheets, row counts, record types, header mapping table (field → header → column → status). The `dropped` echo of the mapper input is a contract kept for the record; the view always passes it empty, since set-aside files are shown per field in step 1.
3. Ambiguous headers: a select with candidate columns. The choice is stored under the file's header signature (m-selector) and reused for the same export format.
4. Lots table with a status per field: `imported` (no mark), `derived` / `derived-residual` / `unreconciled` (mark + source on focus), `manual-required` (empty cell, blocks commit), `manual-optional` (empty cell, does not block). Currency flag on each lot; USD lots show "non simulable tant que non converti" (R2-B6). Imported lots are read-only in the Phase 2 lot form (R2-B5).
   *SUPERSEDED (2026-11-30) : see docs/design-import-completion-ux.md §11 — defaults + notice replace forced acceptance/manual entry for the statuses of the defaulted fields (proposé, hypothèse); manual-required means a blocking class only.*
5. Snapshot selector (§5.4) and conflicts with per-grant differences.
6. Reconciliation checks, residual list (§5.7) and rejected-row report.
7. Manual completion form. Blocking: the commit is refused until these are set:
   *SUPERSEDED (2026-11-30) : see docs/design-import-completion-ux.md §11 — defaults + notice replace forced acceptance/manual entry for the defaulted-field statuses (proposé, hypothèse).*
   a. `isQualified` per grant (Q1);
   b. the unvested vest-price proposal, accepted or edited (W5);
   c. `realizedGains` for EVERY past-sale year (§7.4.7c, attempt 9.6): `capitalGains` is required for every year (blocking; the mapper marks it `manual-required`, §7.4 step 4). A complete year shows the computed `qualifiedGain` (read-only, derived). An incomplete year (R2-B4) collects its `qualifiedGain` by hand with an explicit acknowledgement (arbitration 9.5; the importer cannot compute it without a sale price). Both values are required, finite (validate.ts:87-92);
   d. the sale price of each post-horizon residual sale (§5.7);
   e. the sellable date, where the precedence of §5.2 finds none;
   f. the grant date, where the mapper finds none (an ISO date entered by the user);
   g. `discountTaxedViaPayroll` of an ESPP lot, where the mapper only proposes it (Q6): accepted or edited, never assumed (W5).
   Optional (`manual-optional`, not blocking): `holder` per lot, `ageDate`, `plannedSaleYear`, the declared-absent D19 fields. The seven ClientContext fields are required before any simulation, not before commit.
8. Commit enabled when every blocking field of item 7 is set and every failing check is acknowledged. USD lots commit with the flag visible (Q5, R2-B6).

Privacy notice on the drop zone (French, `PRIVACY_NOTICE`, amended by FX design §6 Deliverable 3): « Les fichiers restent dans votre navigateur. La conversion FX des prix affichés envoie seulement la paire de devises et les dates (ni montant ni identité) à frankfurter.dev. » SUPERSEDED for the network statement, which previously read "The importer makes no network call": reading the files makes no network call, but the preview's displayed-price conversion does (SUPERSEDED, kept for the record; the surface is recorded once, in `docs/design-fx-rates.md` §14).

## 8. Arbitrations (closed) and open items

Closed by the orchestrator: Q1 `isQualified` manual and blocking; Q2 availability date = sellable date with the precedence of §5.2, income year keyed on the acquisition date (applied in HEAD); Q3 `realizedGains` as an array per year; Q4 one snapshot, grouped by holdings content (round-2 B1 refines the signature: the price is an attribute); Q5 USD committable with a visible flag; Q6 D10 default true; Q7 per-line fractional sales (1e-6), tranche sums as a reconciliation rule, lot-level quantities rounded before commit (§5.5).

Open items (non-blocking):
- (a) The residual kinds in the sample need the user to confirm the holdings after those sales (§5.7).
- (b) The ESPP residual quantity must be recounted on the final snapshot before the test fixture is frozen.
- (c) `capitalGains` per past sale year has no formula in this revision (manual slot, §7.4 item 7c); a formula needs confirmation by the engine owner.
  *SUPERSEDED (2026-11-30) : see docs/design-import-completion-ux.md §11 — defaults + notice replace forced acceptance/manual entry for capitalGains.*
- (d) Horizon-year part of `realizedGains`: pre-horizon sales of `horizonStartYear` go to `soldShares` (§5.9). Whether the engine needs a `realizedGains` entry for that year is to be confirmed by the engine owner.

## 9. Tests

- Fixture writer (test helper, `src/io/__fixtures__/xlsxWriter.ts`, about 60 lines): builds XLSX with `CompressionStream("deflate-raw")`, CRC-32 in the central directory, sparse rows with `r` attributes, shared strings, date-styled cells, and the five expanded layouts of §3 (fabricated values; mixed date formats; `$`, `%`, `--`; lower-case `unexercisedgrant`; Summary and Overall Total rows; duplicate header names). Optional variants: `sharedStrings.xml` or `styles.xml` absent; time-format cells; data-descriptor bit set on local headers.
- Reader: round-trip (cells, row numbers, sheet names, shared and inline strings, booleans, error cells); middle-hole row placed by `r` (B7); row number taken from `<row r>` (W8a); DOCTYPE and ENTITY rejected before DOMParser (B8); CRC mismatch → `bad-checksum`; method 9 → `unsupported-zip`; non-zip → `not-a-zip`; missing workbook part → `missing-part`; `s` cell with sharedStrings absent → `missing-part`, sharedStrings absent with no `s` cell → accepted; styles absent → no date conversion; compressed member above 20 MB → `too-large` before inflating; inflated output above 20 MB → stream aborted, `too-large` (W8d); broken sheet XML → `malformed-xml`.
- Date serials: built-in id 14 and custom `d-mmm-yy`; `hh:mm:ss`, `mm:ss` and `[h]:mm` are not date formats (W8e); serial 60 → `null`; serial 61 → 1900-03-01; 1904 epoch flag honoured.
- Mapper: scope resolution, case-insensitive; `unexercisedgrant`, `Options Total`, `SARS Total` and `Shares Blocked total` classified as data or summary as §2 says; duplicate populated in the same record type → manual selector (M3); both date formats normalised; `$187.25` and `--` parsed (percent shapes: see the §0 slice-2 addendum); cross-kind (W3): `Vest Date FMV` ignored on ESPP rows, `Purchase*` ignored on RS rows; ESPP match pairs and tolerances (§4, W2); sell-to-cover counted once; event groups matched by sums (R2-B2) with split sales; quantity gap reported as a gap; uniquely assigned residual before the horizon → `derived-residual`; non-unique → `unreconciled`; unmatched ESPP event → `unreconciled`, never in a lot (W4); residual after the horizon → manual price; `realizedGains` incomplete when a pre-horizon sale has no price, never a zero (R2-B4); collapsed G&L never a sales source (B6); Overall Total value check; remaining check at 1e-6; integer-sum control only for all-integral tranches (W10); lot quantities rounded before commit, rejected when the chain fails (R2-B3); a sale in `horizonStartYear` before `horizonDate` → `soldShares` (W7).
- Snapshot: two holding views with the same grants and unvested quantities form one snapshot even when their prices differ (R2-B1); a different grant set or quantity forms another (Q4); creation date ignored.
- Engine (already covered by `src/engine/arbitrations.test.ts`, no new test needed): `availableFromDate` different from the vest date accepted (:19); income in the vest year (:22); sale before `availableFromDate` rejected (:26); fractional sale lines summing to the held shares within 1e-6 accepted (:75); aggregate beyond the held shares rejected (:83); zero or negative sale rejected (:90); sale before `horizonStartYear` rejected (:94). Still to add: `soldShares` integrality (the validator checks the range only, §5.5); importer rounding; `realizedGains` completeness; the USD exclusion surfaced on the printed sheet (`portfolio.ts:11–14`).
- Optional integration: `samples/etrade/` if present (`describe.skipIf`), structure only, never prints values.

## 10. Risks and limits

- Memory: each sheet is parsed as one DOM tree; the 20 MB caps (compressed and inflated) bound the cost. Large holdings above the cap are rejected with `too-large`, not truncated.
- Browser support: `DecompressionStream("deflate-raw")` is required; unsupported browsers get `unsupported-browser`. No fallback library. Target browsers to verify.
- Export drift: added columns tolerated; renamed required columns reject the view with the header named.
- Snapshot values change with the market; derived prices keep the snapshot identity and date.
- Known limitation (R2-B6): USD lots are excluded from the concentration totals (`portfolio.ts:11–14`) until the FX step; the printable sheet must list them.
- Sample observation (moved from §5.8, I2): no ESPP holdings are held in the sample (all purchases sold); the form stays available for future holdings.
- The event log does not contain sell-to-cover rows; the importer takes them from G&L, which is why both sources are kept.
- Sensitivity: exports contain full holdings. Never committed, never logged; `samples/` stays git-ignored.

Governed by SPEC.md D12, D16, D7, D10, D11 · 2026-11-28
