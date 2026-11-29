# ImportCompletion.test.tsx

Component tests of the completion and commit (§7.4 items 7-8), on a hand-built fabricated result wired to the real
`usePortfolio` store. Covers: the commit-gate matrix (blocking field unset, check unacknowledged, all set), the vest-price
proposal accepted and edited (W5), the incomplete-year acknowledgement and capital-gains entry (R2-B4), the additive budget
entry only on a lot with an unpriced part (D19), labelled « (devise non vérifiée) », and the happy path (commit adds one
lot and records one imported id).
The workbook-to-result path is covered by `etrade.test.ts` and `import/import.test.tsx`, not repeated here.
attempt 9.5: the incomplete-year test requires both manual numbers; a second test checks that a filled year lands in the store context with both values.
