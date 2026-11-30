# ImportField.tsx

One import field of the E*TRADE import view (§7.4 step 1): title with its required/optional mark, the field hint, a
`FileIngest` drop target and the status of each file received by the field (admitted, or rejected with its reason,
as words). The entries and the status copy come from `importInput.ts` (`fieldAccepts`, `entryStatus`).
