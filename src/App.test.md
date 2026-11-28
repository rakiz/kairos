# App.test.tsx

Tests for `App` under jsdom. Four cases:
1. For each of the four tabs (Diagnostic, Runway, Comparateur, Scénarios):
   after selecting it, the non-advice disclaimer is rendered as a `note` landmark.
2. Default state shows the "Simulation à venir (Phases 2–3)" placeholder.
3. Clicking the Runway tab switches the placeholder to "Module Runway — Phase
   suivante" and sets `aria-current="page"` on that tab.
4. The active tab carries the `after:right-0` class (underline drawn); the
   inactive tab carries `after:right-full` (hidden) and not `after:right-0`.
   Class assertion, since jsdom does not compute `::after` styles.
