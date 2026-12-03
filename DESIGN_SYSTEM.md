# DESIGN_SYSTEM.md — kairos

Status: implementation reference (Tailwind v4) · Date: 2026-11-28 · Visual contract: ART_DIRECTION.md

Stack reminder: React + Vite + TypeScript + Tailwind v4 via `@tailwindcss/vite` (vite.config.ts), entry CSS `src/index.css` currently holds only `@import "tailwindcss";`. Recharts 3.11.3 (pinned, SPEC.md Constraints) is in package.json and used by the Runway chart (`src/components/runway/OvershootChart.tsx`); its styling follows §2.5 and is not part of this section.

## 1. Tokens (`src/index.css`)

Implemented as of attempt 5.3. The file is the source of truth; this section describes it.

**Fonts (self-hosted, zero runtime request).** `@fontsource-variable` packages, imported at the top of `src/index.css`:
- `@fontsource-variable/newsreader/opsz.css` and `opsz-italic.css`: family `"Newsreader Variable"`, `wght` 200–800 and `opsz` 6–72 axes.
- `@fontsource-variable/libre-franklin/wght.css`: family `"Libre Franklin Variable"`, `wght` 100–900.
- No `@font-face` is written by hand; no `public/fonts/` directory. Nothing is loaded from Google Fonts.
- Figures: Newsreader serves `tnum` (verified with fontTools). Its default digits are lining (glyph bounds verified: `zero`, `four` span 0 to cap height). `lnum` is not served and is not needed.

**Tailwind v4 `@theme`** (values match ART_DIRECTION):
- Colours: `--color-paper` #f6f3ea, `--color-ink` #1a1a18, `--color-ink-muted` #55524a, `--color-hair` #c9c2b0, `--color-tint` #e9e3d2, `--color-oxblood` #8a2f26 (legal 300 k€ threshold only; no utility is used for it in the current components).
- Fonts: `--font-serif` ("Newsreader Variable", Georgia, serif); `--font-sans` ("Libre Franklin Variable", Arial, sans-serif). Two families only.
- Type scale: `--text-label` 11 px, `--text-note` 14.5 px, `--text-table` 16 px, `--text-body` 17 px, `--text-deck` 18 px, `--text-h2` 24 px, `--text-display` 44 px, `--text-figure` 92 px, `--text-wordmark` 76 px (masthead wordmark, maquette a.html). Each size carries its paired `--text-*--line-height`.
- Spacing: `--spacing: 0.25rem` (Tailwind default base); use multiples of 4 and 8.
- Radii: `--radius-sm` and `--radius-md` at 2 px. `--radius-*: initial` is written to clear the default scale; Tailwind still emits its static `rounded-full` utility when a class is found by scan, so `rounded-full` must not be used.
- Layout: `--container-page` 1180 px (`max-w-page`), `--container-print` 210 mm.

**Custom utilities** (`@utility`):
- `tabular`: `font-variant-numeric: tabular-nums`. Applied to every amount, percentage, count, date and year shown in the UI.
- `opsz-72`: `font-variation-settings: "opsz" 72`. Applied to the masthead wordmark, the display titles (`h2`) and the headline figures (`KeyFigure`).

**Base layer** (`@layer base`): `html` and `body` background `paper`, text `ink`, body family serif at `--text-body`; `:focus-visible` 2 px ink outline, offset 3 px.

**Motion.** `@media (prefers-reduced-motion: reduce)` disables transitions globally.

**Figures.** Lining by default (no deviation). `tabular` gives `tnum`; no `lnum` is declared.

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
- Labels, in order: Import, Diagnostic, Runway, Comparateur, Scénarios (SPEC names, src/App.tsx:14). Keyboard: standard `button`/`a` focus ring, 2 px ink outline offset 3 px.
- State-based switching, no router (SPEC Constraints).

### 2.3 LotTable
- Full width, `border-collapse`. Head: `font-sans text-label uppercase tracking-[0.12em] text-ink-muted border-b border-hair`, amounts columns right-aligned.
- Rows: `border-b border-hair`, padding 14 px vertical. Zero zebra, zero fill.
- Lot cell: name in serif body, plan code in italic note below.
- Amount cells: `font-serif text-table text-right tabular-nums` (lining figures by default).
- Status: uppercase Franklin label at 11 px (`text-label uppercase`), text only, e.g. "Acquis", "Non acquis, 01/09/2027". The date is an `Amount` (tabular).
- Total row: **dérogation, not implemented** (decision of attempt 5.5). The lots can be in several currencies and the FX conversion is wave 4 (D11): a sum across currencies would be a false figure. The totals sit in the Diagnostic KeyFigures, which count EUR lots only and say so. A total row returns with the FX conversion, as `border-b border-ink font-medium`.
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
- Single component `Amount({ value, unit })` that renders `font-serif tabular-nums` and a non-breaking space before the unit (€, %, k€). Formatting uses `Intl.NumberFormat("fr-FR")` with narrow no-break space thousands separator. Every amount in the app goes through it (enforces D15 and the tabular rule).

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
1. Newsreader serves `tnum` in the self-hosted build: verified (fontTools). Default figures are lining: verified (glyph bounds). No `lnum` needed.
2. Libre Franklin variable file covers the weights used.
3. `--radius-*: initial` removes the default scale without breaking Tailwind's own components (none are used in v1).

Governed by SPEC.md D1–D16 · 2026-11-28
