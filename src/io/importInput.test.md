# importInput.test.ts

Tests for `importInput.ts`: the per-field gate (`fieldAccepts`: G&L and benefit admitted, a benefit file rejected from the
G&L field with the view it looks like, collapsed variants rejected with their reason, unknown and unreadable files, the
snapshot family), field admission (`admitFiles`: latest G&L wins, snapshot caps), the snapshot pair roles by name,
the status words (`entryStatus`), the mapper input (collapsed G&L echoed as dropped), the override key and the local ISO
date, and the duplicate-column proposal (`withProposals`, the leftmost-common-column default per record type, the user
override winning) with the pick/pickName workbook predicate (a role-holding workbook-less file is neither picked nor
stamped). Fabricated workbooks through the fixture writer.
