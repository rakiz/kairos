# TrackedCell.tsx

One parsed field of a lot (§7.4 step 4), rendered from its `Tracked` value and status: `imported` shows no mark;
`derived`, `derived-residual` and `unreconciled` show a mark and reveal their source on focus (focusable span,
CSS `group-focus-within`, no script); `manual-required` is an empty cell labelled "à saisir" with its proposal
(W5) when there is one; `manual-optional` is an empty, italic cell labelled "facultatif" that never blocks.

`formatProposal` (optional) formats the proposal of a manual-required cell; the import preview passes `UsdProposal`, so a proposed price never gets an EUR figure.

`effective` (optional, N11, design-import-completion-ux §7.3): the assembled value of an empty field, when a default or an
applied proposal fills it. When present on an empty cell it replaces the « à saisir » branch and shows the value with its
badge (« proposé » for a mapper proposal, « hypothèse » otherwise). `LotsTable` computes it from `assembleEtradeImport`.
