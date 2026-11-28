# App.tsx

Root component. Holds the active module tab in React state (`useState`, no
router, no URL changes, so no absolute routes that would 404 under the
`/kairos/` base).

Layout, top to bottom:
- `DisclaimerBanner` (full width, above everything).
- Header (`border-b border-ink`): `kairos` wordmark (h1, `text-wordmark` 76 px,
  `opsz-72`). Below it, one line with the subtitle (left, italic) and the
  dateline (right, `text-right`, `whitespace-nowrap`): « Règles fiscales 2026 ·
  tax-rules-2026.json · Simulation du — · Aucun dossier chargé ». Years and the
  simulation date slot are `tabular`.
- Tab bar (`nav`, `aria-label="Modules"`, `border-b border-hair`): four buttons,
  uppercase semibold sans labels. Underline: 2 px ink bar, `after:` pseudo-element.
  - Active tab: class `after:right-0` only (underline drawn, `text-ink`,
    `aria-current="page"`).
  - Inactive tab: class `after:right-full` (hidden) plus `hover:after:right-0`
    (draws from the left on hover, 350 ms). `text-ink-muted`.
  - No pills, no filled background.
- Content grid: 12 columns, `gap-x-14 gap-y-11`, `py-11`.
  - Diagnostic: title (h2, `text-display`, `opsz-72`) and deck in 7 columns; a
    placeholder line « Simulation à venir (Phases 2–3) »; two `KeyFigure`
    placeholders in 5 columns (captions marked « Valeur factice (placeholder) »);
    one `Callout` in 7 columns under them. Its level 1 is a question; its level 2
    (« Détail ») states the mechanism without figures.
  - Other tabs: title = tab name (h2), one italic line « Module X — Phase suivante ».

The Callout's rule figures (cap amount, abattement rate) are not in TSX: they
come from the rules JSON in Phase 2 (D15b). A comment in `App.tsx` records this.

The four tabs are placeholders; module content comes in Phases 2–3. No props.
The state is not persisted; a page reload resets to the default tab.
