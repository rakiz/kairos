# etrade.test.ts

Tests of the view mapper `etrade.ts` (design-etrade-import §9, mapper and snapshot items). The workbooks
are built in memory by `__fixtures__/xlsxWriter.ts`, read back with the reader, then mapped. Every value
is fabricated: one grant of three tranches, a holding of 80 unvested shares, one ESPP purchase.

- Default scenario: the RSU lots (shares, sold before the horizon, status, sellable date, vest price,
  account price), the split sale group matched by sums, the realized gain of 2022, the grant and
  benefit-type checks, determinism, and the inline-string variant giving the same result.
- Horizon boundary (W7): a sale in the horizon year before the horizon goes to `soldShares`; on or after
  it goes to `sales[]`.
- Header rows and views (§7.3): a header below metadata rows is found; a renamed required header rejects
  the view naming it; a missing sheet is named; a missing family is rejected and the others continue;
  the collapsed G&L is never a sales source; a duplicate header populated twice is a conflict; an
  impossible date rejects its row; an invalid horizon is refused.
- Residuals (§5.7): unique pre-horizon residual → `derived-residual` with an incomplete year; unique
  post-horizon residual → manual-price sale; no candidate tranche (quantity 15 against 20, 100 and 80) →
  unreconciled; two candidate tranches of one grant with equal remaining quantity (100 and 100) →
  unreconciled, neither tranche is assigned (§5.7 tie-break); quantity gap → unreconciled with
  the gap.
- ESPP (§4, §5.6, W2, W3, W4, M5): the purchase match, the precise G&L values and the payroll flag, the
  two FMV checks and the BenefitHistory FMV check, sell-to-cover counted once, `Vest Date FMV` ignored on
  an ESPP row, an unmatched ESPP event as unreconciled and never in a lot, the realized gain on the market
  value at purchase.
- Rounding (§5.5, R2-B3): a fractional tranche rounds to the nearest integer with a conflict; a lot that
  rounds below 1 is rejected and reported.
- Snapshot and price (§5.3, §5.4, R2-B1): a price disagreement above a centime is a conflict; two holding
  views with the same grants and quantities form one snapshot whatever their prices; a different quantity
  is reported per grant; an overall total that disagrees is a failing check.

- Vest price priority 3 (§5.1): a layout where only the Tax Withholding row carries the price; the release
  value still wins over it.
- Duplicate headers (M3): populated twice with no override → manual-required and a conflict; the override
  names the second column → read, no conflict.
- `proposedDuplicateColumns` (§3 D, AC10/AC15, DEV-1): from a fabricated Unvested sheet with `Unvested Qty.` in
  columns A, B and C, the leftmost column common to every ambiguous record is proposed (a single-populated record
  does not change it); the derivation ignores an explicit user override; ambiguous rows with no common column and
  the unmapped default layout yield no proposal, and without one the existing M3 conflict plus the rejected grant
  row stand.
- Snapshot (§5.4): the alternative chosen by its identity (the primary reported per grant); an identity that
  matches neither view rejects both, naming the expected identities.
- `dropped` echoed unchanged (W14).
- Sellable guards (etrade §5.2): `Release Date` and `Transferable Date` feed no sellable date, only the header and cell
  guards: a Blocked row whose `Release Date` cell is unparseable is rejected with its row number; a Blocked sheet missing
  the `Release Date` column is rejected as a view naming it.

- §5.6 controls: G&L Summary quantity and gain (pass, fail); the unvested Overall Total (pass, fail); the
  per-tranche `within quantity` check, including an over-sold tranche; the integer-sum control on an integral
  tranche and its absence on a fractional one; the half-share rounding (100.5 to 101); a lot over-sold before
  the horizon is rejected after rounding.
- Summary rows (§2, record types): `Options Total`, `SARS Total` and `Shares Blocked total` are not data.
- Header case (§7.3): the G&L and the Restricted Stock headers written in upper and lower case give the
  same result as the canonical case, compared as a whole.
- Refused rows (R7, §7.3): an unvested grant row, a tax withholding row and a benefit-type grant row
  that cannot yield their fields are rejected with their row numbers.
- Duplicate keys (§2, value conflict rule): a second tranche and a second purchase with the same key are refused, the first
  is kept, a conflict is reported.
- ESPP: the `SELL` spelling of an event is accepted; a market value with no Adjusted Cost Basis names the
  Purchase Date Fair Mkt. Value column it reads; `$1,234.50` parses, `--` reads as null.
- Unknown snapshot: both holding views are rejected with a conflict and a rejected row naming the identities.

- Fail-loud G&L (F2): a G&L without a record-type header is rejected naming it.
- Check-only income column (F3): an unparseable `Ordinary Income Recognized` value keeps the sale with its price and date.
- Unusable Plan Type (F4): a sale-like row whose Plan Type is `RSU` is rejected with its row number and is not a sale.
- G&L Summary gain fail (F7): a Summary gain that disagrees with the Sell rows fails its check.
- Row numbers (F7): the withholding and benefit-type rejections assert their row numbers.
- Remaining check boundary (F8): a 5e-7 excess over the quantity passes (100.0000005); a 2e-6 excess fails (100.000002). The exact 1e-6 edge is not tested.

Not covered here: the time-format cell (the reader keeps it numeric; the fixture helper exists, the mapper
does not read a time column), the D19 fields and the lot assembly of §7.2 (not in the contract yet).
- slice-3 (attempt 9.2): `priced pre-horizon sale lines` case: two priced lines on one lot in sale order, one unpriced residual excluded.
