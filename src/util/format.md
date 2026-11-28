# format.ts

French display helpers used by every amount, percentage and date in the UI.

- `formatAmount(value, fractionDigits = 0)`: fr-FR number, no unit (`255 500`).
- `formatEur(value, fractionDigits = 0)`: amount with `€` after a narrow no-break space (`255 500 €`).
- `formatPercent(ratio, fractionDigits = 1)`: ratio 0.221 to `22,1` (the caller adds the `%` unit).
- `formatDate(iso)`: `yyyy-mm-dd` to `dd/mm/yyyy`.
- `parseDecimal(text)`: accepts `,` or `.`, returns `null` for empty or non-finite input. Never coerces to zero.

All separators are normalised to U+202F (narrow no-break space). Tests: `format.test.ts`.
- `quote(text)`: wraps text in « » with inner no-break spaces (UX §10).
- `formatMoney(value, currency, fractionDigits = 0)`: euros through `formatEur`; any other ISO code is shown as `95 000 USD` (no conversion, D11 wave 4).
