# ledger.ts

Display ledger of the runway (R3, R4). Never read by the engine.

- `openLedger(lots)`: held shares = `shares - soldShares` of each engine copy; throws on duplicate lot ids.
- `heldOf(ledger, lotId)`: remaining shares of a lot; throws on an unknown id.
- `recordSale(ledger, lotId, year, shares)`: returns a new ledger with the sale added (input not mutated); refuses a sale of zero shares or more than the held shares (RW-16).
