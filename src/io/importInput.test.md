# importInput.test.ts

Tests for `importInput.ts`: the per-field gate (`fieldAccepts`: G&L and benefit admitted, a benefit file rejected from the
G&L field with the view it looks like, collapsed variants rejected with their reason, unknown and unreadable files, the
snapshot family), field admission (`admitFiles`: latest G&L wins, snapshot caps), the snapshot pair roles by name,
the status words (`entryStatus`), the mapper input (collapsed G&L echoed as dropped), the override key and the local ISO
date, and the pick/pickName workbook predicate (a role-holding workbook-less file is neither picked nor stamped).
`withProposals` (W4, §3 D, AC10, DEV-1): end to end over fabricated files, the proposed leftmost column is read with no
duplicate conflict, the user's column letter wins, the shared-column-free fixture keeps the existing conflict and the
null field, and a supplied memoised header pass is reused across override changes. Fabricated workbooks through the
fixture writer.
