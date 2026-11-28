# gains.ts

Pure gain computations for the qualified plan, non-qualified RSU and ESPP.

- `capRemainingFor`: room left under the legal threshold for the year. `realizedGains` is a table; only the entries of the year count (H15, Q3).
- `qualifiedBase` / `splitAgainstCap`: acquisition gain of a qualified sale and its split under the cap (allowance on the under-cap part only).
- `nonQualifiedVestGain(lot, shares)`, `esppDiscount(lot, shares)`: vest-time salary benefits on the remaining shares (D16: `shares - soldShares`, the caller passes the count).
- `capitalGainOnSale`: per-sale capital gain (the D19 cession gain); `realizedCap` caps the qualified basis so a qualified lot never shows a loss.
- `netSameYear`: same-year netting, used for the legacy gains; a net loss goes to `unusedLoss` and is not carried (H8).

Rates and thresholds are read from the `TaxRules` argument only.
