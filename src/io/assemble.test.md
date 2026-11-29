# assemble.test.ts

Unit tests of `assemble.ts` with fabricated values written by hand (not from the mapper or the workbooks).

- Values: RSU and ESPP fields of §7.2, ids (`grant:vest`, `ESPP:date`), determinism, priced sales and the
  complete-year realized entry carried through.
- Blocking propagation: isQualified, unvested vest price (accepted or not), sellable date, residual sale price,
  incomplete year (acknowledgement and capital gains), performanceBudgetConsumed on a lot with pre-horizon sales;
  `committedLots` excludes a lot with a blocking gap.
- `performanceBudgetConsumedOf` (engine reuse): zero when the sale is not above the vest price; capped at the
  performance budget (`performanceMultiple` x performance) when the gain is larger.
- `nonSimulableLots`: the USD (non-EUR) lot is listed, the EUR lot is not (B6).

attempt 9.6: capital gains of a complete year block until entered; an unaccepted discount proposal blocks; the ESPP-only client takes the account price; a missing grant date blocks until an ISO date is entered.
