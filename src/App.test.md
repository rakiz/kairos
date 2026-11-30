# App.test.tsx

Tests for `App` under jsdom (10 cases, enumerated below).
1. For each of the five tabs (Import, Diagnostic, Runway, Comparateur, Scénarios; `it.each`): after selecting it, that tab carries `aria-current="page"` and the non-advice disclaimer is rendered as a `note` landmark.
2. Nav order: the tab buttons inside the `Modules` navigation read exactly Import, Diagnostic, Runway, Comparateur, Scénarios, in DOM order.
3. Default state mounts the import view (Import is the default tab) and shows the privacy notice.
4. The "Aucun lot saisi" sentence and the "Charger le cas type" action are checked after selecting the Diagnostic tab.
5. Clicking the Runway tab switches the content to "Module Runway — Phase suivante" and sets `aria-current="page"` on that tab.
6. Tab underline: the active tab (Import by default) carries `after:right-0` and not `after:right-full`; the inactive tab (Diagnostic) carries `after:right-full` and not `after:right-0`. Class assertion, since jsdom does not compute `::after` styles.
attempt 9.5: the Import tab mounts the import view; the test asserts the amended privacy notice (the files stay in the browser, and the displayed-price FX conversion sends only the currency pair and the dates — no amount, no identity — to frankfurter.dev).
