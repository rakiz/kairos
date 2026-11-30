# cleanDossier.ts

The clean dossier of the acceptance tests (design-import-completion-ux §7.1): minimal G&L, BenefitHistory and
holding files, written in memory on top of `xlsxWriter.ts` and read back by `xlsx.ts`. Every value is fabricated;
no row of a real export is reproduced.

- `cleanDossierInput()` — the files ready for the mapper: one G&L, one BenefitHistory (an ESPP sheet and a
  Restricted Stock sheet), one holding file (a Blocked sheet and an Unvested sheet).
- `cleanDossierResult()` — the mapped dossier.
- `CLEAN_HORIZON` = 2025-01-01: the past sale of 2024 is before it, the unvested tranche of 2026 after it.
- `CLEAN_SNAPSHOT` = the identity of the holding view (`G-2001|50`, §5.4).

What it carries, and why:

- one grant `G-2001` with two tranches: a vested one of 2024, sold for 40 shares at a price the G&L carries, and an
  unvested one of 2026 (no vest price in the files);
- the past sale is PRICED, so the year is complete and the lot's budget needs no addend: the commit can open with
  zero manual input (A1);
- the ESPP purchase's contribution is not an employee one, so the mapper proposes the payroll taxation of the
  discount (g) and the proposal is applied as a default;
- the blocked view dates the vested tranche (a release date, not a sellable fact) and dates nothing for the unvested one:
  both sellable dates have no First Sellable Date and fall back to vest + 365 days (e);
- the account price (2 000 / 50 = 40) comes from the holding views, which agree;
- the tax collection shares are zero, so the sell-to-cover control passes without a sell-to-cover line.
