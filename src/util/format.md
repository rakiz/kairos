# format.ts

French display helpers used by every amount, percentage and date in the UI.

- `formatAmount(value, fractionDigits = 0)`: fr-FR number, no unit (`255 500`).
- `formatEur(value, fractionDigits = 0)`: amount with `€` after a narrow no-break space (`255 500 €`).
- `formatYear(year)`: a year without thousands grouping (`2027`, never `2 027`); used on the palier and fresh-share lines.
- `formatPercent(ratio, fractionDigits = 1)`: ratio 0.221 to `22,1` (the caller adds the `%` unit).
- `percentFractionDigits(ratio)`: 0 for a whole percent (within 1e-9, so 0.07 × 100 is not shown as `7,0`), 1 when one decimal is exact (0.045 → `4,5`), else 2; keeps a displayed percent from silently rounding to a false integer.
- `formatDate(iso)`: `yyyy-mm-dd` to `dd/mm/yyyy`.
- `parseDecimal(text)`: accepts `,` or `.`, returns `null` for empty or non-finite input. Never coerces to zero.

All separators are normalised to U+202F (narrow no-break space). Tests: `format.test.ts`.
- `quote(text)`: wraps text in « » with inner no-break spaces (UX §10).
- `formatMoney(value, currency, fractionDigits = 0)`: euros through `formatEur`; any other ISO code is shown as `95 000 USD` (no conversion, D11 wave 4).
