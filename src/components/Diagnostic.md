# Diagnostic.tsx

Module 1 content, rendered inside `App` (the twelve-column grid of `main`). Props: `portfolio`
(the `usePortfolio` return value, owned by `App`).

Order, top to bottom (UX_PRINCIPLES §2):
1. Title row: kicker, h2. Empty dossier: « Charger le cas type ». Loaded dossier: « Remplacer par le cas type », which asks for an inline confirmation (« Confirmer le remplacement » / « Annuler »). Loading the demo also closes any open edit, so an edit can never turn into a duplicate.
2. Three KeyFigures: value of acquired lots (EUR), concentration (acquired lots over acquired lots plus
   the wealth outside employer stock), latent gain (EUR, acquired and unvested). Each caption states its
   basis. Empty dossier: one italic sentence, no figure.
3. A line when non-EUR lots exist: the count (`Amount`) and the currency codes are listed from the lots; they are shown raw and excluded from totals (conversion FX à venir, D11).
4. Callout « Repère de sensibilisation » when the acquired-lot concentration is above
   `pedagogy.concentrationAlertRatio` from the rules file (0.5). Level 2 states the mechanism, no figure.
5. Lot list: table (`LotTable`), « Ajouter un lot », and `LotForm` inline in add or edit mode. Imported lots (`portfolio.importedIds`, B5) are read-only: `onEdit` ignores their id, so no edit form opens for them; their deletion stays allowed.
6. Client context: `ContextForm`.
7. The pedagogical Callout on the annual cap, text only, no figure (D15b wiring comes later).

Totals use EUR lots only. Every amount in captions goes through `Amount`. The latent-gain caption states the
hypothesis for unvested lots (base = current price). The state is in memory: a reload empties the dossier (wave 4 adds persistence).
Tests: `Diagnostic.test.tsx` (renders `App`): demo figures, USD exclusion, inline delete, add/edit (pre-fill, no duplicate),
replace-during-edit, callout above threshold, field errors, percent round-trip, tab survival.
