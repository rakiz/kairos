# App.test.tsx

Tests for `App` under jsdom. Three cases:
1. For each of the four tabs (Diagnostic, Runway, Comparateur, Scénarios):
   after selecting it, the non-advice disclaimer is rendered as a `note` landmark.
2. Default state shows the "Simulation à venir (Phases 2–3)" placeholder.
3. Clicking the Runway tab switches the placeholder to "Module Runway — Phase
   suivante" and sets `aria-current="page"` on that tab.
