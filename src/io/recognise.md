# recognise.ts

File recognition for the E*TRADE import (design-etrade-import §7.4 step 1). Pure: `recogniseFile(file, workbook)`
matches each sheet of a parsed workbook against the mapper's header sets (exported from `etrade.ts`), by
header row, never by file name.

- attempt 9.6: the slot is decided per FILE from its set of sheet kinds (order-independent): benefit = ESPP AND Restricted
  Stock sheets; a Restricted Stock sheet alone = the expanded cross-check; a benefit-type-only file = dropped
  (`subset-of-expanded`); G&L collapsed = `glCollapsed`, dropped (`cross-check-only`, never read). `dropped` is the reason.
- `ViewSlot`: `gl`, `benefit`, `holdingStatus`, `byStatus`, `holdingBenefitType`, `glCollapsed`. The collapsed
  G&L has its own recognition header set (`GL_COLLAPSED_HEADERS`, not the mapper's); the field gate (`fieldAccepts`) sets it aside before any
  field test (`cross-check-only`): a collapsed G&L is never admitted to a field, and the mapper never reads that role (B6).
- Decision precedence of the file (`decideFile`, first match wins): G&L expanded; G&L collapsed; the holding pair
  (Blocked and Unvested); the benefit pair (ESPP and Restricted Stock); a Restricted Stock sheet alone (cross-check);
  a benefit-type-only sheet (dropped). Files with none of these: unknown.
- A sheet's header row is the first row carrying every required header of a set (same rule as the mapper).
- `candidates`: the slots the file can fill. Two holding slots = a snapshot choice (holdingStatus or byStatus,
  both recognised by the same header sets). A benefit-type sheet drops the file (`subset-of-expanded`) only when none
  of the higher-precedence rules below matched (`decideFile`); it is not "dropped only when it is the only kind".
- `signature`: `headerSignature(sheet, headers)` of the located row, the key of the `columnOverrides` entries.
- `columnLetter(index)`: `A`, `B`, … `AA`, used for column overrides and the header table.
