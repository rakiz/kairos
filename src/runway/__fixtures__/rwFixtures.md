# rwFixtures.ts

Shared fixtures of the runway tests (runway design §9 preamble).

- `RW_RULES` (engine placeholder-scale 2026 rules), `RW_SESSION` = `2026-11-30`, `rwCtx` (engine `CTX`, optional overrides).
- `rwParams(overrides)`: target 300 000, FIFO, horizon 10, wait 3, no refresh, reference price 200.
- `dossierRsu` / `dossierEspp`: engine copies built on the engine's `RSU_BASE` / `ESPP_BASE`.
- `salesOf(tranches, lots)`: turns a calendar into engine `SaleEvent`s; the sale price is the lot's current price, valid for a zero growth path only.
