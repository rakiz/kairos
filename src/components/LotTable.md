# LotTable.tsx

Table of the client's lots (DESIGN_SYSTEM §2.3): Lot, Statut, Parts, Valeur de marché, Plus-value latente,
actions. Props: `lots` (raw, for ids and labels), `reported` (a `ReportedLot` per lot id, from `Diagnostic`), `onEdit(id)`, `onRemove(id)`, optional `importedIds` (B5): an imported lot renders read-only, with
« lot importé — lecture seule » in place of « Modifier »; its deletion stays allowed.

- Amounts: `Amount` (tabular, right-aligned cell). A converted lot shows its EUR figure, then its raw amount with the rate and its date: « 28 500 USD au taux BCE du <date> (<rate>) » under the value, « base d’acquisition par action : 70 USD au taux BCE du <date> (<rate>) » under the latent gain (the value uses today's rate, the basis the acquisition-date rate). A pending lot shows its raw amount and « conversion en attente »; an excluded lot shows its raw amount and « exclu : <reason> ». No converted figure is shown for a pending or excluded lot.
- Status: uppercase Franklin label 11 px (DESIGN_SYSTEM §2.3), words « Acquis » or « Non acquis, » followed by the vest date as an `Amount`.
- Hypotheses (§5.4, A7): each entry of the lot's `hypotheses` renders as its own line under the type line, labelled by its kind: « proposée : {notice} » (kind `propose`) or « hypothèse : {notice} » (kind `hypothese`), with « fiscale » inserted before the colon when the entry is fiscal (« proposée fiscale : … », « hypothèse fiscale : … »). A lot without entries shows none. Display only.
- Parts = held shares. Value and latent gain come from `engine/portfolio.ts`.
- Delete asks for an inline confirmation in ink text (UX_PRINCIPLES §8), no modal, no red.
- No total row: dérogation recorded in DESIGN_SYSTEM §2.3 (lots in several currencies, FX wave 4). Totals are the Diagnostic key figures.
