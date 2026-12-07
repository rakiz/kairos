# LotCorrections.tsx

Zone 2 of the completion (design-import-completion-ux §6.2, §7.3): the per-lot corrections, closed by default. It
replaces the VestProposals, DiscountProposals, SellableDates and GrantDates parts of the deleted `LotBlockingFields.tsx`.

One `<details>` per grant holds a dense table (acquisition, quantity, sellable date, vest price, grant date); ESPP
purchases share one table (sellable date, payroll discount select). Every inline input shows the value the lot carries
after defaults and corrections, with its hypothesis mark (« hypothèse », « hypothèse fiscale », « proposé »), so a
defaulted value is never shown as missing. Writes go to `manual` through `withEntry` (formEntries.ts).

The vest price is editable on every RSU tranche, not only unvested ones: a vested tranche with no price source takes a
fiscal default (§4 b′) that the user must be able to correct.

The payroll discount select shows « — à choisir — » while the discount is a blocking gap (no value, no proposal): the draft
`false` never reads as « Non soumis ».

Each hypothesis mark is « à vérifier — proposé », « à vérifier — hypothèse fiscale » or « à vérifier — hypothèse » (rev
2.1 §3 C, AC9), followed by its §5.3 notice as visible text under the value (not only a tooltip).

W3 ids: the first input of each hypothesis field carries `field-<field>-<first subject>` (sellable date, vest price,
grant date, ESPP discount row); the ESPP discount select also carries `field-discount-<lot id>` for the blocking link.
Non-input targets (the discount row) are `tabIndex={-1}` so `revealField` can focus them.
