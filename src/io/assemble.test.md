# assemble.test.ts

Unit tests of `assemble.ts` with fabricated values written by hand (not from the mapper or the workbooks), plus the
clean dossier of the acceptance tests (`__fixtures__/cleanDossier.ts`).

- Values: RSU and ESPP fields of §7.2, ids (`grant:vest`, `ESPP:date`), determinism, priced sales and the
  complete-year realized entry carried through.
- Defaults (§4): an unanswered grant is not qualified (one fiscal entry per grant); the mapper's proposal applies
  to an unvested vest price and the account price to a vested lot with no price source; the first acquisition
  date of the grant stands in for a missing grant
  date; the account price stands in for the price of a sale after the horizon; a year stands at 0 capital gains;
  the payroll proposal applies to an ESPP discount.
- The sellable default (§13): an RSU with no sellable date in the files falls back to vest + 365 days, an ESPP to its
  purchase date, both as `hypothese` (not fiscal); `isEsppLotId` pins the id-based lot kind used by the summary. Each default has its entry; a value the user supplied has none.
- Blocking: the incomplete year (its acknowledgement and its qualified gain), the ESPP purchase price, the payroll
  taxation of a discount the files say nothing about, a sale after the horizon with no account price to stand in,
  a snapshot with no price at all (the vest price keeps no entry), and `performanceBudgetConsumed` on a lot with an
  unpriced pre-horizon part; `committedLots` excludes a lot with a blocking gap.
- Acceptance: A1 (the clean dossier opens the gate with zero manual input and names its fiscal defaults), A3
  (every default has its entry, none has an entry for a value the user supplied), A4 (the sellable date of the
  files has no entry, the fallback has one; the released tranche of the fixture has a blank First Sellable Date, so it
  defaults to vest + 365 days, not its Release Date) and the attachment of the grant entry to every lot of its grant.
- `performanceBudgetConsumedOf` (engine reuse): zero when the sale is not above the vest price; capped at the
  performance budget (`performanceMultiple` x performance) when the gain is larger.
- `nonSimulableLots`: the USD (non-EUR) lot is listed, the EUR lot is not (B6).
