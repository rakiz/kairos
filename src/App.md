# App.tsx

Root component. Holds the active module tab in React state (`useState`, no router, no URL changes, so
no absolute routes that would 404 under the `/kairos/` base) and the client dossier through
`usePortfolio()`, called here so the dossier survives a tab switch.

Layout, top to bottom:
- `DisclaimerBanner` (full width, above everything).
- Header (`border-b border-ink`): `kairos` wordmark (h1, `text-wordmark`, `opsz-72`), subtitle and dateline.
  The dateline follows the dossier state: « Aucun dossier chargé », or « Dossier chargé, N lots » (`Amount`).
- Tab bar (`nav`, `aria-label="Modules"`): six buttons, in the order Import, Diagnostic, Runway, Optimisation, Comparateur, Scénarios. Active tab: `after:right-0`, `aria-current="page"`.
  Inactive: `after:right-full`, `hover:after:right-0`.
- Content grid: 12 columns, `gap-x-14 gap-y-11`, `py-11`.
  - Diagnostic: `<Diagnostic portfolio={portfolio} fx={fx} />` (see `components/Diagnostic.md`). `fx` is the FX store, created once at mount (`createFxStore`, `todayIso` fixed then, or the `todayIso` prop for tests). `useFxRates` resolves the dossier's `requiredPairs` (one GET per missing pair, through the store). The Import tab receives the same `fx` (its preview converts the displayed USD cells).
  - Import: `ImportSection` mounts Z0 (`components/DossierContinuity.md`) above `EtradeImportView`. Z0's counts come
    from `portfolio`, its statement from `DOSSIER_PERSISTED`, and its report from the App-owned `report` state; its
    « Voir le diagnostic » button sets the active tab without changing `location`.
  - Other tabs: title = tab name (h2), one italic line « Module X — Phase suivante ».

The Runway tab mounts `Runway` (`fx`, `portfolio`, and the `runwayEdits` and `runwayStrategy` states held here, so a tab switch keeps the CGP's inputs and the displayed strategy; design-runway §7.1). `runwayStrategy` starts `null`: no strategy is preselected, the Runway tab proposes the three and shows the detailed views only after the user picks one.

The new « Optimisation » tab (Q-E, right after Runway) mounts `Optimizer` (`components/Optimizer.md`). It receives the SAME `runwayEdits` for the shared planning inputs (§6.5), plus the optimizer edits, last result and selected plan held here next to the Runway state. `optimizerResult` starts `null` and `optimizerSelection` starts `null`: no run and no plan preselection on mount; the tab switch keeps both. The other two tabs (Comparateur, Scénarios) remain placeholders. The state is not persisted (wave 4).
attempt 9.5: tabs are Import, Diagnostic, Runway, Comparateur, Scénarios, in that order; Import is the default tab (`useState<Tab>("Import")`), so the first screen is the import view. Import mounts `EtradeImportView` with `fx={fx}` (the import preview converts its displayed USD cells) and `ImportCompletion` as the completion slot, wired to the same `usePortfolio` as Diagnostic. It passes `demo={{ lotCount, loadDemo }}` to `EtradeImportView` (the « cas type » action).

`report` (`ImportSummary | null`) is App state next to the dossier: `ImportCompletion` writes it through the slot and Z0
reads it, so the last commit report remains visible when the user leaves and returns to the Import tab. `loadDemo` is
the single demo-load path: it resets the dossier and clears the report, on both the Import and Diagnostic tabs. The
Optimisation tab was added between Runway and Comparateur afterwards (see the tab bar above).
