# App.test.tsx

Tests for `App` under jsdom (13 cases: six via `it.each`, seven named cases, enumerated below).
1. For each of the six tabs (Import, Diagnostic, Runway, Optimisation, Comparateur, Scénarios; `it.each`): after selecting it, that tab carries `aria-current="page"` and the non-advice disclaimer is rendered as a `note` landmark.
2. Nav order: the tab buttons inside the `Modules` navigation read exactly Import, Diagnostic, Runway, Optimisation, Comparateur, Scénarios, in DOM order; the new tab is after Runway (Q-E).
3. Default state mounts the import view (Import is the default tab) and shows the privacy notice.
4. The "Aucun lot saisi" sentence and the "Charger le cas type" action are checked after selecting the Diagnostic tab.
5. Clicking the Runway tab mounts the Runway module (heading « Calendrier de cession », empty-dossier sentence « Aucun lot »; the empty dossier takes the early return, so this case does not show the no-selection prompt, which is covered by `Runway.test.tsx`; the placeholder is no longer used for Runway) and sets `aria-current="page"` on that tab. The placeholder sentence is checked on Comparateur instead.
6. Tab underline: the active tab (Import by default) carries `after:right-0` and not `after:right-full`; the inactive tab (Diagnostic) carries `after:right-full` and not `after:right-0`. Class assertion, since jsdom does not compute `::after` styles.
7. A Runway input (target) edited, then a tab switch and back: the edited value and the selected strategy (B2) are kept (design-runway §7.1; the parameters live in `App`). Runs on the Diagnostic demo dossier; the B2 radio is still checked after the switch, so the Runway tab has lots.
attempt 9.5: the Import tab mounts the import view; the test asserts the amended privacy notice (the files stay in the browser, and the displayed-price FX conversion sends only the currency pair and the dates — no amount, no identity — to frankfurter.dev).

Z0 continuity tests: the persistence statement follows the observed value of `DOSSIER_PERSISTED` after loading the demo;
a full commit through fabricated clean-dossier files (G&L, benefit and holding, the horizon set to the fixture's date)
checks the report and the `distinctHypotheses` count of the persisted dossier, then checks both survive a Diagnostic
round-trip and that « Voir le diagnostic » activates the Diagnostic tab without changing `location`. The same case
then replaces the dossier at the import tab's replace-confirm: the report is cleared and Z0 states the demo counts.
