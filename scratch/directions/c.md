# Direction C — Gravure privée

Mockup: `scratch/directions/c.html` · Status: design proposal, not validated with the CGP.

## Concept

kairos is an engraved private-bank folio: warm parchment, a double bronze frame, small capitals and one deep green for the figures that matter. The page is composed like a statement prepared for a family office meeting: ceremony without ornament overload, and a clear hierarchy from the chapter numeral down to the figure. The client should feel that the number was prepared with care for this conversation.

## Pairing (Google Fonts, 1 family)

- **EB Garamond** (400, 500, 600, italic 400). Used for everything, including labels, which are set in true small capitals via `font-variant-caps: all-small-caps` (EB Garamond includes the `smcp` feature). A single family keeps the page coherent and the file small.

Assumptions to verify:
- EB Garamond's `lnum` and `tnum` features are present in the served build (the mockup uses `lining-nums tabular-nums` on amounts). Old-style figures are the default in Garamond; if `lnum` is missing, figures would drift in tables.
- `all-small-caps` renders true small caps in the browser, not synthetic ones. A Chrome render shows the labels as small caps; a pixel-level check on Safari and Firefox is not done.

## Palette (7 tokens)

| Token | Hex | Usage | Contrast on parchment |
|---|---|---|---|
| parchment | `#F4EFE6` | page background | — |
| panel | `#E9E1CF` | callout background, row hover | ink 11.7:1 on panel |
| ink | `#2A2520` | body text, chapter headings | 13.3:1 |
| ink-muted | `#6B6255` | labels, italic notes, axis text | 5.2:1 (4.6:1 on panel) |
| hair | `#D8CDB8` | row rules, dividers, dotted gridlines | decorative only |
| green | `#1E4D3A` | headline figures, active tab, total row, bars | 8.4:1 |
| bronze | `#8A6436` | frames, rules, roman numerals, cap threshold, units | 4.6:1 |

Bronze is used at text sizes only at 4.6:1, which passes AA for normal text; keep it off body copy to preserve margin.

## Layout language

- **Frame**: the whole folio sits in a double-line frame (1 px bronze border plus 1 px hairline outline offset 6 px). It is the signature element and it prints.
- **Axis**: centred. Masthead, chapter titles, KPIs and footers are centred; tables and body copy stay left-aligned for reading. This is a deliberate formal axis, not a symmetric dashboard.
- **Density**: low to medium, with generous vertical rhythm (30–34 px between sections). The page is long but reads as a sequence of plates.
- **Asymmetry**: limited to the chart/callout duo (1.55 / 1).

## Component treatment

- **Non-advice banner**: a bronze-ruled band, centred italic text, small-caps kicker in bronze. It reads as a notice on the folio, with the legal weight carried by the frame.
- **Tabs**: small capitals, centred, active tab in green with a bronze underline that expands on hover or activation. Labels from `App.tsx:4`.
- **Lot table**: bronze header rules, hairline rows, small-caps headers in bronze. The total row is green. The status is a small-caps label (green for acquis, bronze for non acquis).
- **Recharts chart**: green bars, a dotted hairline grid, the 300 k€ cap as a bronze line with an italic label. With Recharts: `Bar fill` green, `CartesianGrid strokeDasharray="1 3"` in hair, `ReferenceLine` bronze, `Label` in EB Garamond (requires custom tick components to force small caps; Recharts renders text via SVG, which accepts CSS `font-variant-caps`).
- **Callout**: panel background, inner double-line border (inset 5 px), small-caps kicker, italic second paragraph. This is the most "engraved" element and the one most likely to be copied.
- **Print sheet (D14)**: the frame becomes a single bronze line and the background goes white (`@media print`). Garamond prints very well at 12 pt and above; the design is the most print-compatible of the three after A.

## Animation stance (2 micro-interactions max, no library)

1. Tab underline expands from the centre on hover/activation (300 ms ease). A quiet engraving-like reveal.
2. Table row background moves to panel colour on hover (200 ms). Optional.

No animated figures; numbers appear already set.

## Risks and collisions

- **Cliché: "luxury private bank".** Garamond, deep green, bronze, parchment and a frame is the standard visual language of private-banking websites. This is the highest cliché risk of the three and may read as a template for wealth managers, which is the audience, but also as "same as every other wealth brand". Mitigation: keep the green confined to figures and the frame to one element.
- **Garamond at distance.** Thin serifs at 14–17 px on a projected or shared laptop screen lose contrast faster than a grotesque. The table body (17 px) and the italic notes (14–15 px) are the weakest points. Mitigation: raise notes to 16 px minimum and drop italics for figures.
- **Small caps in data labels.** Small caps reduce legibility of mixed alphanumerics (e.g. "NON ACQUIS, 03/2027" in the status column). Mitigation: keep dates and codes in lowercase.
- **Old-style vs lining figures**: confirmed risk (see Assumptions above).
- **Frame on screen**: the double frame consumes about 60 px of horizontal space each side at 1440 px. Fine on a laptop; check on 1280 px.

## Why kairos lives here

This direction gives the meeting its gravity: the page treats the client's concentration as a family matter to be decided with an adviser, not a number on a dashboard. The bronze frame and green figure make the sell-or-wait decision feel considered. It is the direction that most explicitly sounds like "rendez-vous patrimonial".

## Tailwind v4 notes (not implemented)

- `@theme` for the seven tokens and `--font-serif` (EB Garamond).
- Small caps via a custom utility (`font-variant-caps: all-small-caps`), since Tailwind has no built-in small-caps class; define it once in `@layer utilities`.
- `tabular-nums` and `lining-nums` must be combined on amounts (Tailwind's `tabular-nums` alone does not set `lnum`).
