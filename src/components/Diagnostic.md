# Diagnostic.tsx

Module 1 content, rendered inside `App` (the twelve-column grid of `main`). Props: `portfolio`
(the `usePortfolio` return value, owned by `App`) and `fx` (the FX store, owned by `App`).

Order, top to bottom (UX_PRINCIPLES §2):
1. Title row: kicker, h2. Empty dossier: « Charger le cas type ». Loaded dossier: « Remplacer par le cas type », which asks for an inline confirmation (« Confirmer le remplacement » / « Annuler »). Loading the demo also closes any open edit, so an edit can never turn into a duplicate.
2. Three KeyFigures: value of acquired lots (EUR), concentration (acquired lots over acquired lots plus
   the wealth outside employer stock), latent gain (EUR, acquired and unvested). Each caption states its
   basis. Empty dossier: one italic sentence, no figure.
3. A block when non-EUR lots exist: the sentence with the status counts (converted, « en attente de conversion », excluded with their reasons). Then the rate legend when at least one rate resolved (effective date, requested date when it differs, « dernier taux publié » for a provisional rate). Then the O2 line stating the GET surface (currency pair and valuation date only), shown whenever a foreign lot exists, whatever the rate state. Then the cache notice « Cache local indisponible » when the store is not persisted. The captions of the vested value and latent gain add a « Base : » line when a foreign lot exists (converted lots only, the non-converted count named).
4. Callout « Repère de sensibilisation » when the acquired-lot concentration is above
   `pedagogy.concentrationAlertRatio` from the rules file (0.5). Level 2 states the mechanism, no figure.
5. Lot list: table (`LotTable`), « Ajouter un lot », and `LotForm` inline in add or edit mode. Imported lots (`portfolio.importedIds`, B5) are read-only: `onEdit` ignores their id, so no edit form opens for them; their deletion stays allowed.
6. Client context: `ContextForm`.
7. The pedagogical Callout on the annual cap, text only, no figure (D15b wiring comes later).

Each lot is converted through `toReportedLot` (`fx/convert.ts`) with `lookupFxRate(fx, …)`, at render time; the figures use the converted views only (a pending or excluded lot is counted nowhere, never as 0). `useFxSnapshot(fx)` re-renders the view when a rate resolves. The LotForm and ContextForm receive the converted views (`otherLots`, `lots`) and the counts of pending and excluded lots. Captions state the base (converted lots only). Every amount in captions goes through `Amount`. The latent-gain caption states the
hypothesis for unvested lots (base = current price). The state is in memory: a reload empties the dossier (wave 4 adds persistence).
Tests: `Diagnostic.test.tsx` (renders `App`, fetch stubbed per test): converted demo figures at 0 decimals (281 511, 23,8, 61 305, 29,1), the USD row (EUR figure with the raw origin), the legend with the provisional date, pending while in flight, excluded with its reason when offline; inline delete, add/edit (pre-fill, no duplicate),
replace-during-edit, callout above threshold, field errors, percent round-trip, tab survival.
