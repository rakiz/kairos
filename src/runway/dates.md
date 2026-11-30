# dates.ts

UTC calendar arithmetic on ISO `yyyy-mm-dd` dates (no local timezone shift).

- `addDays(iso, days)`: plain day arithmetic. A vest plus 365 days crosses a leap day when one falls in between (2031-06-15 + 365 = 2032-06-14).
- `addMonths(iso, months)`: calendar months; a day past the target month's end is clamped to its last day (28 or 29 February for a 31 January).
