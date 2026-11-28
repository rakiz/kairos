# ART_DIRECTION.md — kairos

Status: binding reference for visual decisions · Date: 2026-11-28 · Source direction: scratch/directions/a.md (retained by the user)

## Concept

**Ink & paper: the screen and the printed sheet share one language.**

kairos reads like the economics section of a serious French daily, set on cream paper. Serif display for the figures that carry the message, a tracked sans for the machinery (labels, tabs, table heads), hairline rules for structure, generous margins for calm. The tool is a dated, sourced page, not a live dashboard. The page the CGP shows on screen is the page the client takes home.

## Typography

Two families, no third.

| Role | Family | Weights | Notes |
|---|---|---|---|
| Display and headline figures | Newsreader (opsz 72) | 400, 500 | Headline, KPI figures (`opsz` 72) |
| Body, tables, notes | Newsreader (text optical size) | 400, italic 400, 500 | Figures in tables use `tabular-nums` |
| Labels, kickers, tabs, table heads | Libre Franklin | 400, 600, 700 | Uppercase, tracked 0.12–0.14em |

Scale (px, desktop; print uses the same ratios at 1 pt = 1.33 px):

| Token | Size | Use |
|---|---|---|
| figure-xl | 92 | KPI headline figure |
| display | 44 | Module title |
| h2 | 24 | Block heading |
| deck | 18 | Module lede |
| body | 17 | Body copy, callout body |
| table | 16 | Table figures and labels (minimum for any amount) |
| note | 14.5 | Italic notes, footnotes, banner |
| label | 11 | Kickers, tab labels, table heads (Franklin, uppercase) |

Rules:
- **`font-variant-numeric: lining-nums tabular-nums` is mandatory on every amount, percentage, count and date.** Newsreader's default figures are lining (verified 2026-11-28); the applied utility is `tabular-nums` (tnum). No exception in tables, KPIs, charts or print.
- No text below 11 px. No italic figures.
- Measure: body copy at most 60–65 characters per line (`max-width: 44–60ch`).
- Verification: Newsreader serves `tnum` and its default figures are lining (fontTools glyph bounds, 2026-11-28). No deviation. See DESIGN_SYSTEM.md §1.

## Palette

Seven tokens. Monochrome plus one ink red, reserved.

| Token | Hex | Semantic use |
|---|---|---|
| paper | `#F6F3EA` | Page background (screen). Print background is white. |
| ink | `#1A1A18` | Text, primary rules, primary figures, bars |
| ink-muted | `#55524A` | Secondary text, table heads, notes, axis labels |
| hair | `#C9C2B0` | Hairlines, row rules, dividers, dotted gridlines |
| tint | `#E9E3D2` | Quiet panel: callout background, selected row |
| oxblood | `#8A2F26` | **Printing red, reserved to the legal 300 000 € threshold** (cap line, cap label, cap-exceeding bar annotation). Nothing else. |
| (none) | — | No green, no blue, no gradient. |

Contrast (WCAG formula, computed): ink on paper 15.7:1; ink-muted on paper 7.0:1; oxblood on paper 7.5:1; ink on tint 13.6:1. All text pairs pass AA.

Semantic encoding never relies on colour alone: a state is always a word or a typographic mark (e.g. "Acquis" / "Non acquis, 03/2027"; the cap line is also labelled "Plafond 300 k€").

Note: the mockup used oxblood for the banner kicker and the callout rule. Under this contract those move to ink (kicker in Franklin small caps, callout rule in ink). Oxblood is never decorative.

Accompaniment tones: none in v1. If a positive state later needs a colour, a single deep green may be proposed as a change request with a contrast check; it is not part of this contract.

## Layout grammar

- **Container**: 12-column grid, max-width 1180 px, 56 px side gutters on screen. Print uses 0 gutter inside the sheet margin.
- **Asymmetry is the rule**: module header 7/5 (title and deck left, KPIs right); chart/callout 7/4. No symmetric three-card rows.
- **Structure by hairline, not by box**: 1 px ink rule under masthead and tab bar; 1 px hair between blocks; 3 px ink rule top of the banner. No cards, no shadows, no filled panels except the callout.
- **Whitespace**: 36–44 px between blocks, 14–16 px table row padding. Whitespace is a feature, not a gap to fill.
- **Masthead**: brand as a large serif word, right-aligned dateline (client, meeting date, reference price, rules year).
- **Radii**: 0 to 2 px at most. Never pill-shaped.

## Motion stance

Three micro-interactions maximum, CSS only, no animation library.
1. Tab underline draws from the left on hover (`right` transition 350 ms).
2. Table row rule darkens on hover (optional).
3. Callout detail expands with a `grid-template-rows` 0fr→1fr transition (progressive disclosure, 250 ms).

Forbidden: count-up numbers, entrance animations, chart load animations on the print path, parallax, loaders that imply processing. A figure appears already set.
Respect `prefers-reduced-motion` (transitions off).

## Print DNA

The printed sheet is **the same page**, not a derivative.
- Same typefaces, same tokens, same hairlines, same figures, same order.
- Removed on print: tabs, buttons, hover states, the demo-data switch.
- Kept on print: the banner, the masthead, the dateline, every block, every footnote.
- Background white; ink text; hairlines at print weight (0.5 px minimum).
- Blocks do not break across pages (`break-inside: avoid`).
- The print sheet structure is defined in DESIGN_SYSTEM.md (PrintSheet, D14).

## Rejected directions (one line each)

- **B. Instrument de précision** — rejected: monospace figures and a visible graticule are the right instrument, but the grid-and-mono language drifts toward a SaaS admin panel and gives the print sheet a technical tone the client would not take home.
- **C. Gravure privée** — rejected: Garamond with small caps, deep green and bronze frame is the standard private-bank visual code (high cliché risk), and thin serifs in small sizes weaken figures at 1 m on a shared laptop.

Governed by SPEC.md D1–D16 · 2026-11-28
