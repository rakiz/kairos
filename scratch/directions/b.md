# Direction B — Instrument de précision

Mockup: `scratch/directions/b.html` · Status: design proposal, not validated with the CGP.

## Concept

kairos is a measuring instrument: a visible 80 px column grid, hairline frames, and every amount set in a monospace so that digits line up like graduations on a gauge. The screen is the primary surface, the figures are the message, and nothing decorative competes with them. Clarity at a distance is the requirement, because the laptop is turned toward the client.

## Pairing (Google Fonts, 2 families max)

- **Archivo** (variable `wdth` 62–125, `wght` 400, 500, 700). Grotesque for labels, headings and body. Headings use `font-stretch: 90–92%` for a compact, instrument-panel tone.
- **IBM Plex Mono** (weights 400, 500). Every amount, percentage, count, date and tabular cell. `font-variant-numeric: tabular-nums` is set on the family and reinforced by the monospace advance.

Assumption to verify: Archivo's `wdth` axis is served by the Google Fonts CSS2 endpoint with the requested range (the mockup requests `wdth` 62–125 and only uses 90–92%). IBM Plex Mono is monospace by construction, so `tnum` is not needed for alignment.

## Palette (7 tokens)

| Token | Hex | Usage | Contrast on bg |
|---|---|---|---|
| bg | `#F5F5F3` | page background, neutral off-white | — |
| ink | `#111214` | text, primary rules, KPI figures | 17.2:1 |
| ink-muted | `#5E6269` | labels, notes, axis text | 5.6:1 |
| grid | `#D4D7DC` | column grid, hairlines, row dividers | decorative only |
| panel | `#E8EAEE` | hover row, KPI progress track | ink 16:1 on panel |
| red | `#C8102E` | threshold line, non-advice marker, callout rule | 5.4:1 |
| blue | `#0F4C81` | data bars, focus ring | 8.1:1 |

Red and blue carry meaning only: red is a limit, blue is a measured quantity.

## Layout language

- **Visible grid**: the page background carries an 80 px vertical hairline pattern (`background-image` linear gradient, 5 % ink). The grid is the instrument's graticule; it is the first thing a viewer notices, which is the point.
- **Structure**: 12-column layout; blocks split along grid lines (intro 4 columns, KPIs 8; chart 8, callout 4). Filets of 1 px separate every block.
- **Density**: high but ordered. Table rows 11 px padding, mono 13.5 px; labels 11 px uppercase.
- **Asymmetry**: the masthead is 5/7 (brand left, meta right with three cells); the chart is 8/4.

## Component treatment

- **Non-advice banner**: a 1 px ink bottom rule with a 10 px red square marker and the text in regular weight with the first clause bold. The strip is part of the header, not a coloured alert.
- **Tabs**: numbered segments (`01 Diagnostic` ... `04 Scénarios`), mono index, 3 px bottom border on the active tab. Hover shows the grid colour. Keeps the four labels from `App.tsx:4` and adds the indices.
- **Lot table**: mono numerals right-aligned, status as a bordered micro-tag (solid for acquis, dashed for non acquis, which is a visual encoding of the vesting state), total row framed by ink rules.
- **Recharts chart**: close to the native Recharts look: `CartesianGrid` at 1 px grid colour, mono `YAxis`/`XAxis` ticks, blue `Bar`, `ReferenceLine` in red dashed with a mono label. Recharts fits this direction without custom styling (see risks: Recharts is not yet installed).
- **Callout**: boxed in the callout column with a 2 px red left rule and mono secondary text for the pedagogical sentence.
- **Print sheet (D14)**: same grid and mono figures; `@media print` removes the grid background and tabs and keeps the table unbroken. The grid is screen-only to avoid toner-heavy print; figures remain legible in pure black.

## Animation stance (3 micro-interactions max, no library)

1. Tab colour and underline transition (150 ms linear). Confirms the active module.
2. Table row background on hover (120 ms). Tells the CGP which lot is under the cursor during discussion.
3. KPI progress bar: a static horizontal bar reading the concentration fraction. No animation on load; it is an instrument reading, not a loader.

Focus ring is a 2 px blue outline, offset 2 px, for keyboard use.

## Risks and collisions

- **Generic Swiss/SaaS dashboard look.** This is the main risk and the brief rules it out explicitly. The mockup avoids it by the monospace figures, the visible graticule and the absence of cards or shadows, but a second iteration with real data could slide toward "Stripe-like admin panel". Mitigation: keep the KPI figures unboxed and the table without zebra.
- **Monospace for prose.** Used only for numbers, dates and secondary notes. Long prose (the callout body) stays in Archivo.
- **Print**: the grid background is removed in print; the mono figures are legible. Print the mockup before choosing, because grid and rules could print heavy on some printers.
- **Warmth**: this direction is cold by design. It is the least likely of the three to feel like a private-bank letter. That is the trade-off: precision over reassurance.

## Why kairos lives here

The instrument metaphor fits a tool that measures a single position against a threshold at a given date. The red threshold line and the mono reading are the instant the CGP points at: here is the number, here is the limit, here is the date. The product is a calibrated reading, and this direction makes that legible from across the table.

## Tailwind v4 notes (not implemented)

- `@theme` for the seven tokens and `--font-sans` (Archivo), `--font-mono` (IBM Plex Mono).
- The column graticule is a single utility class with `background-image` in `@layer base`; it must be disabled in print.
- `tabular-nums` plus `font-mono` on every amount cell.
