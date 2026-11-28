# usePortfolio.ts

React state for the client dossier: `lots: Lot[]` and `clientContext: ClientContext`, held in
`useState` (no persistence until wave 4, so a reload empties the dossier, see UX_PRINCIPLES §1 and §7).

Returns `{ lots, clientContext, addLot, updateLot, removeLot, setClientContext, resetDemo }`:
- `addLot(lot)`: appends. The caller provides a unique id.
- `updateLot(lot)`: replaces the lot with the same id; unknown ids are ignored.
- `removeLot(id)`: removes by id.
- `setClientContext(ctx)`: replaces the whole context.
- `resetDemo()`: loads the « Cas type Tech » dossier from `data/demo.ts` (lots and context together).

Starts with no lots and `defaultClientContext()` (from `data/defaults.ts`). Tests: `usePortfolio.test.tsx`.
