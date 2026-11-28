# DESIGN_SYSTEM.md — kairos

Status: implementation reference (Tailwind v4) · Date: 2026-11-28 · Visual contract: ART_DIRECTION.md

Stack reminder: React + Vite + TypeScript + Tailwind v4 via `@tailwindcss/vite` (vite.config.ts), entry CSS `src/index.css` currently holds only `@import "tailwindcss";`. Recharts is required by SPEC.md Constraints but is not yet in package.json: adding it is a Phase 3 task, not part of this document.

## 1. Tokens (`src/index.css`)

Tailwind v4 reads theme variables from `@theme`. The skeleton below replaces the current one-line file; all values come from ART_DIRECTION.md.

```css
@import "tailwindcss";

/* Self-hosted fonts: no third-party request at runtime (local-first, see PRODUCT.md) */
@font-face {
  font-family: "Newsreader";
  src: url("/fonts/newsreader-variable.woff2") format("woff2");
  font-weight: 400 600;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: "Newsreader";
  src: url("/fonts/newsreader-italic-variable.woff2") format("woff2");
  font-weight: 400 600;
  font-style: italic;
  font-display: swap;
}
@font-face {
  font-family: "Libre Franklin";
  src: url("/fonts/libre-franklin-variable.woff2") format("woff2");
  font-weight: 400 700;
  font-display: swap;
}

@theme {
  /* Colour: monochrome + reserved printing red */
  --color-paper: #f6f3ea;
  --color-ink: #1a1a18;
  --color-ink-muted: #55524a;
  --color-hair: #c9c2b0;
  --color-tint: #e9e3d2;
  --color-oxblood: #8a2f26; /* legal 300 kEUR threshold ONLY */

  /* Fonts */
  --font-serif: "Newsreader", Georgia, "Times New Roman", serif;
  --font-sans: "Libre Franklin", Arial, Helvetica, sans-serif;

  /* Type scale (name -> size; line-height in paired --text-*--line-height) */
  --text-label: 0.6875rem;          /* 11 px */
  --text-label--line-height: 1.4;
  --text-note: 0.90625rem;          /* 14.5 px */
  --text-note--line-height: 1.5;
  --text-table: 1rem;               /* 16 px */
  --text-table--line-height: 1.45;
  --text-body: 1.0625rem;           /* 17 px */
  --text-body--line-height: 1.5;
  --text-deck: 1.125rem;            /* 18 px */
  --text-deck--line-height: 1.45;
  --text-h2: 1.5rem;                /* 24 px */
  --text-h2--line-height: 1.2;
  --text-display: 2.75rem;          /* 44 px */
  --text-display--line-height: 1.08;
  --text-figure: 5.75rem;           /* 92 px */
  --text-figure--line-height: 0.95;

  /* Spacing: Tailwind default base (0.25rem); use multiples of 4 and 8 only */
  --spacing: 0.25rem;

  /* Radii: heritage of print. 2 px maximum. */
  --radius-*: initial;
  --radius-sm: 2px;
  --radius-md: 2px;

  /* Layout */
  --container-page: 1180px;
  --container-print: 210mm;
}
```

Notes: `--radius-*: initial` clears the default radius scale; `rounded-full` must not be used (ANTI_PATTERNS). Two families only: `font-serif` for figures and body, `font-sans` for labels and tabs. Fonts live in `public/fonts/`; resolve URLs with `import.meta.env.BASE_URL` (base `/kairos/`).

## 2. Components

### 2.1 NonAdviceBanner
- Full width, `border-t-[3px] border-ink border-b border-ink py-2.5`, text `font-serif italic text-note`.
- Kicker "Avertissement" in `font-sans text-label uppercase tracking-[0.14em] text-ink` (ink, not oxblood).
- `role="note"` kept (current `DisclaimerBanner.tsx`). Rendered on screen and print, never dismissible.
- Copy (FR, fixed): « Outil pédagogique — simulation indicative. Ne constitue ni un conseil en investissement ni une consultation fiscale. Le conseil relève du CGP. »

### 2.2 Tabs
- `nav` with `aria-label="Modules"`, `border-b border-hair`, links separated by `gap-8`.
- Label: `font-sans text-label uppercase tracking-[0.14em] text-ink-muted`; active `text-ink` with a 2 px ink underline (`after:` pseudo-element).
- Hover: underline draws from left (CSS transition on `right`). No pill, no filled background.
- Labels: Diagnostic, Runway, Comparateur, Scénarios (SPEC names, App.tsx:4). Keyboard: standard `button`/`a` focus ring, 2 px ink outline offset 3 px.
- State-based switching, no router (SPEC Constraints).

### 2.3 LotTable
- Full width, `border-collapse`. Head: `font-sans text-label uppercase tracking-[0.12em] text-ink-muted border-b border-hair`, amounts columns right-aligned.
- Rows: `border-b border-hair`, padding 14 px vertical. Zero zebra, zero fill.
- Lot cell: name in serif body, plan code in italic note below.
- Amount cells: `font-serif text-table text-right tabular-nums` with `lining-nums`.
- Status: small-caps label (`font-variant-caps: all-small-caps` on Franklin or uppercase label at 11 px), text only, e.g. "Acquis", "Non acquis, 03/2027".
- Total row: `border-b border-ink font-medium`.
- Footnote below the table: italic note explaining "Base d'acquisition" (valeur au vesting for RSU, juste valeur à l'achat for ESPP, SPEC ESPP extension).

### 2.4 KeyFigure
- Label on top: Franklin label uppercase, `text-ink-muted`, `border-t border-ink pt-4`.
- Figure: `font-serif text-figure font-normal tracking-[-0.03em] tabular-nums` with unit `<small>` at 0.42em, no letter-spacing.
- Caption: italic note, ink-muted, max two lines, states the basis (e.g. "RSU et ESPP rapportés au patrimoine de 2 000 k€").
- Two KPIs side by side separated by `border-l border-hair pl-7`.
- The figure is always the message: never inside a coloured box.

### 2.5 Recharts treatment (Phase 3)
- Bars: `fill` ink (`#1A1A18`). Single series per year; no legend box.
- Axes: `stroke` ink-muted at 1 px; tick labels Newsreader `tabular-nums` 13 px, `fill` ink-muted; x labels Franklin 12 px uppercase.
- Grid: `CartesianGrid` horizontal only, `stroke` hair, `strokeDasharray="2 4"`, or none.
- Threshold: `ReferenceLine y={300000 or 300}` in `stroke` oxblood 1.5 px, label "Plafond 300 k€" in Franklin, oxblood. This is the only place oxblood appears in charts.
- Value labels: Newsreader tabular, placed inside the bar top in paper colour when the bar is tall enough, otherwise above in ink.
- `isAnimationActive={false}` everywhere (no chart motion).

### 2.6 Callout (pedagogical)
- `border-l-2 border-ink pl-5 py-1`, background none (or `bg-tint` when inside a dense block). Label in Franklin uppercase label size, body in Newsreader italic deck size.
- Disclosure: "Détail" toggle expands the technical detail with the 0fr→1fr transition (see ART_DIRECTION motion).
- No icon. No colour apart from ink.

### 2.7 Amount (utility component)
- Single component `Amount({ value, unit })` that renders `font-serif tabular-nums lining-nums` and a non-breaking space before the unit (€, %, k€). Formatting uses `Intl.NumberFormat("fr-FR")` with narrow no-break space thousands separator. Every amount in the app goes through it (enforces D15 and the tabular rule).

### 2.8 Buttons, forms, empty state
- Actions are text buttons in Franklin label size, ink, 1 px underline; no filled button in v1. Destructive actions use ink and an inline confirmation, never red.
- Inputs: underline only (`border-b border-ink`), serif table size, `inputmode="decimal"`, French display format, validation on blur. Errors: text below the field prefixed « Erreur : », never colour-only.
- Empty state: one italic sentence and one text action (« Charger le cas type »). No illustration, no card.

### 2.11 PrintSheet (D14)
Same page structure, rendered by `@media print` from the same components (no second layout). Order, top to bottom:
1. Banner (NonAdviceBanner), mandatory on every page.
2. Masthead: brand, dossier label, client context (filing status, householdParts, holder names if entered), simulation date, rules file name and `rulesTaxYear`.
3. Frozen-rules flag if `frozenAssumption` (D9), shown as a labelled line, never hidden.
4. Override listing (D3 thresholdOverridden, D15d): each overridden parameter, its default and its value; "Aucune modification" if none.
5. Lots table (LotTable), including the ESPP basis footnote.
6. Concentration diagnostic (Module 1): KPIs and stress-test table.
7. Year-by-year sale plan (Module 2): table per tax year with lots sold, acquisition gain, cap consumed, tax, net proceeds; lot-ordering strategy named with its "heuristique pédagogique, non optimale" notice (D8).
8. Scenario comparison (Module 4): three columns, no ranking, no highlighted winner.
9. Print-safe SVG charts (pipeline, threshold line) with captions.
10. Pedagogical explanations: short, numbered, one idea each.
11. Footer: rules filename, simulation date, page x / y.

Print rules: `break-inside: avoid` on blocks; white background; hairlines ≥0.5 px; tabs and buttons hidden; `@page { size: A4; margin: 18mm 16mm; }`.

## 3. Open verification (blocking before merge)
1. Newsreader serves `tnum` and `lnum` in the self-hosted build (check with a font inspector or a test page).
2. Libre Franklin variable file covers the weights used.
3. `--radius-*: initial` removes the default scale without breaking Tailwind's own components (none are used in v1).

Governed by SPEC.md D1–D16 · 2026-11-28
