# Direction A — Éditorial patrimonial

Mockup: `scratch/directions/a.html` · Status: design proposal, not validated with the CGP.

## Concept

kairos reads like the economics section of a serious French daily: a serif display for the headline figures, hairline rules, and a print page that is the same page as the screen. The tool's job is to put one dated, sourced fact in front of the CGP and the client at the moment the sale decision is discussed. Ink on paper gives that fact the weight of a published statement.

## Pairing (Google Fonts, 2 families max)

- **Newsreader** (display and text, variable `opsz` 6–72). Weights 400 (figures, body), 500 (headings), italic 400 (notes, callouts). Use `opsz` 72 for the headline and KPI figures, text optical size for body. Figures use `font-variant-numeric: lining-nums tabular-nums`.
- **Libre Franklin** (labels, kickers, tab bar, table headers). Weights 400, 600, 700, always uppercase with 0.12–0.14em tracking at 10.5–12 px.

Assumption to verify before adoption: Newsreader exposes `tnum` and `lnum` in the served Google Fonts build. The mockup relies on it; a render check in Chrome shows aligned columns but has not been checked glyph by glyph.

## Palette (7 tokens)

| Token | Hex | Usage | Contrast on paper |
|---|---|---|---|
| paper | `#F6F3EA` | page background, print background is white | — |
| ink | `#1A1A18` | text, rules, primary bars | 15.7:1 |
| ink-muted | `#55524A` | secondary text, table headers, notes | 7.0:1 |
| hair | `#C9C2B0` | hairline dividers, row rules | decorative only |
| oxblood | `#8A2F26` | alert: cap threshold, callout rule, disclaimer kicker | 7.5:1 |
| tint | `#E9E3D2` | optional panel (callout hover, selected row) | ink 13.6:1 on tint |
| (no 7th colour) | — | the palette stays monochrome plus one ink red | — |

Contrast values computed with the WCAG relative-luminance formula, not measured on a device.

## Layout language

- Grid: 12-column container capped at 1180 px with 56 px gutters. Asymmetry is deliberate: the module block is 7/5 (title and deck left, two headline figures right), the chart block is 7/4 with the callout in the narrow column.
- Density: low. Vertical rhythm of 36–44 px between blocks; tables at 14–16 px rows.
- Masthead: the brand is set as a large serif word, with a right-aligned dateline (client context, meeting date, reference price). This is the "front page" of the simulation.
- Hairlines do the structural work; no cards, no shadows, no filled panels except the callout's left rule.

## Component treatment

- **Non-advice banner**: full-width strip with a 3 px ink top rule and a 1 px bottom rule, text in italic serif, kicker in oxblood small caps. It reads as a legal note at the top of a newspaper page, not as a warning box. The component keeps `role="note"` (existing `DisclaimerBanner.tsx:3`).
- **Tabs**: small uppercase sans labels; the active tab is marked by a 2 px ink underline; inactive tabs get a 1 px underline draw on hover. Labels stay the four current names from `App.tsx:4`.
- **Lot table**: no fills, no zebra. Column headers are tracked uppercase; the status is a small uppercase label; a double rule closes the total row. Numbers are right-aligned with `tabular-nums`. The "Base d'acquisition" column is footnoted (valeur au vesting for RSU, juste valeur à l'achat for ESPP), which matches the SPEC wording (lines 197–199, 247–251).
- **Recharts chart**: print-first means hand-tuned SVG look: bars in ink, thin dotted gridlines, the 300 k€ cap as an oxblood line with a tracked label. With Recharts the bars are `Bar fill="ink"`, `CartesianGrid strokeDasharray="2 4"`, `ReferenceLine y={300}` with `stroke` oxblood. Recharts is required by SPEC.md:51 but absent from `package.json`; see risks.
- **Callout**: pedagogical note in italic serif with a 2 px oxblood left rule. No icon.
- **Print sheet (D14)**: the page is the sheet. `@media print` removes tabs, forces white background, and keeps blocks unbroken. Serif on white prints cleanly; no colour is required to read the figures.

## Animation stance (2 micro-interactions max, no library)

1. Tab underline draws from left on hover (`transition: right .35s ease`). Signals navigation without motion noise.
2. Table row rule darkens on hover. Optional; can be dropped.

No entrance animations, no count-up numbers: on a client screen a moving figure reads as a dashboard.

## Risks and collisions

- **Editorial look can read as magazine, not tool.** A CGP may find the serif headline figures "beautiful but slow" in a live meeting. Mitigation: keep the KPI figures and table at tabular 16 px minimum, test at 1 m on a laptop before choosing.
- **Serif figures at small sizes.** Newsreader at 14 px in the table is readable but less crisp than a sans; the risk is greatest in the Runway module with dense year-by-year numbers. Mitigation: switch table body to the text optical size and sans labels.
- **Collision with generic "premium" templates**: low, because the palette is monochrome plus one red. The risk is that the masthead resembles a news site; the brand word is small enough not to read as a masthead.
- **Font-loading**: Google Fonts is a third-party GET. It sends the visitor's IP to Google but no client data. For a strict local-first claim the families should be self-hosted (woff2 in `public/`). See compare.md.

## Why kairos lives here

kairos is the moment to act: a dated page, a single figure the CGP can point to, and a printed sheet that carries the same weight as the screen. The serif-and-hairline language says "this is the state of the file on this date", which is exactly what a sell-now decision needs.

## Tailwind v4 notes (not implemented)

- `@theme` block in `src/index.css` for the seven tokens; `font-serif` and `font-sans` as `--font-*` tokens.
- Use Tailwind's `tabular-nums` utility on every amount cell (`tabular-nums` exists in Tailwind v4 core utilities).
- Print styles stay in `@media print` in CSS, not Tailwind print variants, to match the mockup.
