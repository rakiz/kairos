# UI_REFERENCES.md — kairos

Status: pattern references · Date: 2026-11-28

These references are patterns, described in words. No screenshots, no copied layouts, no third-party assets are stored in this repository (rights). Each pattern is named for what it teaches kairos, and each comes with what we do not take from it.

## 1. Financial-press editorial grids (print economics sections)

- **Pattern**: a serif display for headline figures, hairline column rules, asymmetric columns (a wide story column beside a narrow data or explanation column), tracked sans for labels and kickers, generous margins.
- **Takes for kairos**: the 7/5 and 7/4 asymmetry (ART_DIRECTION, Layout grammar); the hairline as the only structural device; the small tracked sans for labels; the dateline in the masthead.
- **Does not take**: multi-column body text, pull quotes, photography, section ornaments, a masthead wider than the brand word.

## 2. Swiss annual reports (financial statements)

- **Pattern**: tabular figures aligned to the right edge; a sparing chart style (thin axes, one data colour, labels instead of legends); footnotes that carry the basis of every figure; a restrained use of a single accent colour for a threshold.
- **Takes**: `tabular-nums` discipline on every amount; the footnote-as-hypothesis habit (UX_PRINCIPLES §4); one accent used only for a legal limit (oxblood reserved to 300 k€).
- **Does not take**: the large-chart, full-bleed hero; the glossy paper tone; cold sans-only typography (kairos keeps a serif for figures).

## 3. Private-bank client decks (presentations to families)

- **Pattern**: sober covers, a single ink colour on paper, small-caps section titles, a legal notice on every page, figures given as statements with their basis underneath.
- **Takes**: the permanent non-advice notice treated as a page element, not a footer afterthought; the principle that one figure per page carries the message; the calm tone of captions.
- **Does not take**: the luxury codes (deep green, bronze frames, gilt rules, Garamond small caps as a brand signature). These are the cliché risk recorded in compare.md.

## 4. Printable one-page fact sheets (funds, term-sheet style)

- **Pattern**: a dense single page with a clear hierarchy, a dated header, a tables-first body and a notes block at the bottom, designed to be read on paper and attached to an email.
- **Takes**: the PrintSheet structure in DESIGN_SYSTEM §2.11 (banner, dateline, hypotheses, tables, notes, footer with date and rules file).
- **Does not take**: boxed sections with coloured headers; disclaimer text in tiny type.

## 5. Project internal references

| Path | Status | Why |
|---|---|---|
| `scratch/directions/a.html` | **Retained** | The chosen direction (ink and paper). Static mockup of the Diagnostic page: banner, masthead, tabs, KPIs, lot table, cap chart, callout. Use it as the visual check for the first implemented screen. |
| `scratch/directions/b.html` | Rejected | Instrument direction: monospace figures and visible graticule. Rejected for drift toward SaaS admin tone and a technical print look. Kept only as a reference for tabular discipline. |
| `scratch/directions/c.html` | Rejected | Private-bank direction: Garamond small caps, deep green, bronze frame. Rejected for high cliché risk and weak small-size legibility of figures. |
| `scratch/directions/compare.md` | Reference | Comparison table and the self-hosting recommendation for fonts. |

Note: the retained mockup uses Google Fonts via `<link>`; the production build must self-host (DESIGN_SYSTEM §1). The mockup is a visual reference, not production code.

## 6. Component libraries

- **21st.dev and Magic UI**: inspiration only. A component may be read to understand a pattern (for example a disclosure or a number ticker), then re-written in kairos tokens from scratch or copied and adapted with attribution noted in the commit. These libraries are never installed as dependencies, and their default styles (gradients, glow, blobs, shadows, pill buttons, animated numbers) are incompatible with ART_DIRECTION and must be removed. Any use is reviewed against ANTI_PATTERNS.md.
- **lucide-react**: the only permitted icon set, and only if an icon is genuinely needed (for example the import status). It is not installed today (package.json has none). Adding it is a dependency decision to be taken explicitly; the default position is no icons in v1 (DESIGN_SYSTEM §2.10 empty state has none).
- **Recharts**: required by SPEC.md Constraints, not yet installed. Used as the chart engine with the treatment in DESIGN_SYSTEM §2.5.
- **Tailwind UI and shadcn-style kits**: not used. Their default component geometry (rounded cards, filled buttons, pill badges) is the opposite of the ink-and-paper contract.

## 7. What we look at when a new pattern is proposed

1. Does it strengthen the figure-first hierarchy (UX_PRINCIPLES §2)?
2. Does it survive the print sheet (UX_PRINCIPLES §6)?
3. Does it use only the seven tokens and two families (DESIGN_SYSTEM §1)?
4. Does it avoid animation, gradients and rounded geometry (ANTI_PATTERNS)?
5. Can it be written in fewer than 80 lines without a dependency? If not, it is proposed as a dependency decision, not merged silently.

## 8. Reading list (no assets stored)

- Read the reference in full (article, report, deck) before taking a pattern; keep notes in words, never screenshots.
- Record the pattern name and the source in the commit message that introduces it, so that the origin of a decision stays traceable.

Governed by SPEC.md D1–D16 · 2026-11-28
