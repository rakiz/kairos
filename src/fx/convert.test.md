# convert.test.ts

Tests of `toReportedLot` (FX design §8.6).

- Oracles are numeric (`toBeCloseTo`): the 2-decimal intermediates (67.3533, 86.7027, 26 010.81, 5 804.82) are not
  rendered text.
- The money-field coverage (§8.6-f) is a compile-time check: `satisfies Record<…MoneyField, …>` over the numeric
  fields of `RsuLot`/`EsppLot`, so a new money field in `domain.ts` breaks the typecheck until it is classified.
- `convertAmount` (import preview primitive): a resolved lookup converts at its rate, pending carries no figure, a future date is excluded with its reason and no figure.
- Covers EUR pass-through, pending vs excluded precedence, D19 exclusions with no lookup, and the date set
  against `requiredRateDates`.
