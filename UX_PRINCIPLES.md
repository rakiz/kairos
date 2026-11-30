# UX_PRINCIPLES.md — kairos

Status: binding interaction rules · Date: 2026-11-28 · Visual contract: ART_DIRECTION.md · Components: DESIGN_SYSTEM.md

These principles govern every screen and every print sheet. When a feature conflicts with one of them, the feature is changed, not the principle.

## 1. Navigation: tabs by state, never by URL

- Five modules as tabs, in order: Import, Diagnostic, Runway, Comparateur, Scénarios (TABS in src/App.tsx:14). Switching is React state, not a route.
- Reason: GitHub Pages serves `/kairos/` only; a reload on a deep URL returns 404 (SPEC Constraints). Any absolute route is forbidden.
- Reload-safety: the active tab may reset to Import (the default tab) on reload; the client state (lots, context, overrides) must survive a reload through the explicit persistence path (localStorage, Phase 2, and .json save/load). A reload must never lose client data silently.
- Tabs are always visible; no hidden menus, no drawers. A CGP in a meeting must reach any module in one click.

## 2. The figure first

- The number is the message. Each module opens with its key figure (KeyFigure), then the explanation, then the detail.
- Order inside a block: figure → one-sentence reading → supporting table or chart → callout. Never the reverse.
- Headline figures are large (92 px) and unboxed. A table never outranks the figure it explains.
- One primary figure per module. Secondary figures are smaller and labelled as secondary.

## 3. Progressive disclosure, never buried

- Level 1 (always visible): the figure, its unit, its caption and its basis line.
- Level 2 (one click, "Détail"): the calculation steps, the tax split (PFU vs barème delta, D4), the per-year breakdown.
- Level 3 (Advanced parameters panel, D15c): every rule parameter, with "modifié" badge and reset.
- Rule: a fiscal detail never appears in Level 1 without a path to Level 2. A detail is never shown only in Level 3.
- Expansion uses the callout disclosure pattern; no modal dialogs for explanations.

## 4. Every figure carries its hypothesis

- Each figure states its basis in the caption: year (`rulesTaxYear`), FX basis (`fxRateBasis`, D11), reinvestment profile (D13), price used (cours de référence), lot-ordering strategy (D8).
- If the figure uses a frozen ruleset, the flag is visible next to the figure, not only in a footer (D9).
- If a parameter is overridden, the figure shows it: a small "paramètre modifié" marker linking to the override list (D15d, D3).
- A number without its hypothesis is a defect, not a style choice.

## 5. Pedagogy in the flow

- Explanations appear where the question arises: the 300 k€ cap explanation next to the pipeline chart, the ESPP timing explanation next to the ESPP row, the rebound rate definition next to the rebound figure.
- Each explanation is one idea, in two to four sentences, in the callout style. No glossary pages, no tooltips as the only carrier of information.
- Pedagogy describes mechanisms, not actions. Allowed: « Au-delà de 300 000 € cédés sur une année, la fraction excédentaire ne bénéficie plus de l'abattement de 50 %. » Forbidden: « Il faut vendre avant fin 2026. »
- Scenarios are presented side by side with no winner badge, no ranking, no "recommended" label (SPEC Module 4, non-advice).

## 6. Screen and print are one experience (D14)

- The print sheet is generated from the same state and the same components as the screen. A figure on screen that differs from the printed figure is a bug.
- Print preview is part of the review checklist for every module change.
- Removed on print: navigation, buttons, hover-only information. Everything the client needs to understand a figure stays on paper.
- The printed sheet is complete on its own: banner, dateline, hypothesis, overrides, rules file name, simulation date.

## 7. Errors and empty states are explicit

- Import errors: a rejected-line report listing each line, its reason and its column; the user confirms before anything is committed (D12). Silent drops are forbidden.
- Parse errors on numeric fields: the field shows the error in text below it: « Erreur : valeur attendue en euros. » No silent coercion to zero.
- FX unavailable: the figure shows the manual rate in use and says so; the offline fallback is visible, never hidden (D11).
- Rules not found for a year: the frozen-rules flag and the substituted year are shown (D9). Errors follow the project's deviation protocol (RULES.md: violations are never silent).
- Empty state: one italic sentence and one text action (« Charger le cas type »). No illustrations.

## 8. Input discipline

- Numeric inputs accept decimal comma and decimal point, display French format, and validate on blur, not on each keystroke.
- Demo dataset "Cas type Tech" is one click away on the empty state and in the header of the Preparation view.
- Destructive actions (delete lot, reset overrides) ask for inline confirmation in ink text. No modal, no red button.
- Save/load `.json` is explicit: the file name includes the date; the import shows what will be replaced.

## 9. Accessibility (AA minimum)

- Contrast AA on all text pairs; computed values in ART_DIRECTION.md.
- Colour never carries meaning alone. The cap threshold is a line plus a label; statuses are words.
- Keyboard: every control reachable, visible focus ring (2 px ink), logical tab order.
- Charts: `role="img"` with a text alternative and the same values available in the adjacent table.
- Motion: respect `prefers-reduced-motion`; no information carried only by motion.
- Language: `<html lang="fr">` (already set in index.html).

## 10. French copy quality

- Guillemets « » with inner no-break spaces.
- No-break space before %, €, k€, M€, and before `:`, `;`, `!`, `?`.
- Thousands separator narrow no-break space; decimal comma.
- Dates: 27/11/2026 in tables; « 27 novembre 2026 » in prose.
- Tone: calm, precise, short sentences, no exclamation marks, no emoji, no « vous devriez ».
- Terminology is fixed: « gain d'acquisition », « plus-value de cession », « plafond annuel », « rabais ESPP », « lot acquis / non acquis ». Do not vary synonyms across screens.

## 11. Time and context

- The tool must answer a question in under a minute of meeting time: the demo dataset loads in one click, the headline figure is visible without scrolling on a laptop (1440 × 900 target).
- No onboarding tour, no first-run modal. The banner and the masthead are the orientation.
- The dateline always shows the simulation date and the rules year, so a printed sheet dated in 2026 is not mistaken for a later state.

Governed by SPEC.md D1–D16 · 2026-11-28
