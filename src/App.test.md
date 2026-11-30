# App.test.tsx

Tests for `App` under jsdom: 7 cases.
1. For each of the four tabs (Diagnostic, Runway, Comparateur, Scénarios; `it.each`): after selecting it, the non-advice disclaimer is rendered as a `note` landmark.
2. Default state shows the empty dossier: the "Aucun lot saisi" sentence and the "Charger le cas type" action.
3. Clicking the Runway tab switches the content to "Module Runway — Phase suivante" and sets `aria-current="page"` on that tab.
4. Tab underline: the active tab carries `after:right-0` and not `after:right-full`; the inactive tab carries `after:right-full` and not `after:right-0`. Class assertion, since jsdom does not compute `::after` styles.
attempt 9.5: the Import tab mounts the import view; the test asserts the amended privacy notice (the files stay in the browser, and the displayed-price FX conversion sends only the currency pair and the dates — no amount, no identity — to frankfurter.dev).
