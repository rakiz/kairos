# usePortfolio.ts

React state for the client dossier: `lots: Lot[]` and `clientContext: ClientContext`, held in
`useState` (no persistence until wave 4, so a reload empties the dossier, see UX_PRINCIPLES §1 and §7).

Returns `{ lots, clientContext, sales, importedIds, addLot, updateLot, removeLot, setClientContext, commitImport, resetDemo }`:
- `addLot(lot)`: appends. The caller provides a unique id.
- `updateLot(lot)`: replaces the lot with the same id; unknown ids are ignored.
- `removeLot(id)`: removes by id.
- `setClientContext(ctx)`: replaces the whole context.
- `resetDemo()`: loads the « Cas type Tech » dossier from `data/demo.ts` (lots and context together).

Starts with no lots and `defaultClientContext()` (from `data/defaults.ts`). Tests: `usePortfolio.test.tsx`.

`DOSSIER_PERSISTED` (boolean, currently `false`) is the named persistence boundary read by the Import tab's continuity
panel: it states whether the dossier survives a page reload. The persistence layer flips the flag inside this module;
the UI never reads storage.

- attempt 9.4: `sales` (post-horizon sales of imported lots), `importedIds` (B5 read-only ids), `commitImport({lots, sales, context})` (appends, records ids, replaces the context when given). `resetDemo` clears sales and imported ids. No domain type change.
- attempt 9.5: `commitImport` skips an incoming lot whose id already exists (manual or imported), never appends a duplicate id, drops the sales of the skipped lots, and returns `{ added, skipped }` (`ImportCommitOutcome`).
