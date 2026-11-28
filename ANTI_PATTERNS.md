# ANTI_PATTERNS.md — kairos

Status: prohibitions, enforced in review · Date: 2026-11-28

A violation is a review finding. Visual anti-patterns are judged against ART_DIRECTION.md; rule violations (marked **[kairos]**) are blocking. Each entry names the failure and the replacement.

## A. Generic visual anti-patterns (aesthetic)

1. **Purple-to-blue or any gradient background, text or button.** Replacement: flat paper, flat ink.
2. **Centred generic hero** (large headline, sub-headline, two buttons, illustration). Replacement: left-aligned masthead with the brand word and a dateline (ART_DIRECTION, Layout grammar).
3. **Three identical cards in a row** (icon, title, text). Replacement: asymmetric blocks separated by hairlines.
4. **Ultra-rounded corners** (radius above 2 px), pill buttons, pill badges. Replacement: square or 2 px corners; text buttons; status as words.
5. **Inter (or any default system UI sans) as the brand face.** Replacement: Newsreader and Libre Franklin only (ART_DIRECTION, Typography).
6. **SaaS dashboard layout**: sidebar with icons, KPI tiles with coloured arrows, sparkline grids, notification bell, avatar. Replacement: tab bar and a single page per module.
7. **Decorative blobs, floating shapes, orbs, background illustrations.** Replacement: nothing. Whitespace is the decoration.
8. **Emoji anywhere in the UI, copy or print sheet.** Replacement: a typographic mark or a word.
9. **Sections without a deliberate visual reason** (a band of colour to "break up" the page, a card to "group" two lines). Replacement: a hairline, or no element.
10. **Drop shadows and elevation** on any element. Replacement: hairline rule.
11. **Icon-only buttons** without a text label. Replacement: text action.
12. **Carousels, tickers, auto-playing content, rotating testimonials.**

## B. kairos rule violations (blocking)

13. **[kairos] Amount without `tabular-nums`.** Every amount, percentage, count and date uses `lining-nums tabular-nums` (ART_DIRECTION, Typography; DESIGN_SYSTEM §2.7 `Amount`). Raw `<span>{value}</span>` for money is forbidden.
14. **[kairos] Rate, threshold or yield displayed without its visible hypothesis** (year, rules file, frozen flag, FX basis, profile). See UX_PRINCIPLES §4.
15. **[kairos] Print sheet that diverges from the screen** (different figure, different order, missing banner, missing override listing). The sheet is generated from the same state and components (D14).
16. **[kairos] Animation dependency**: an animation library (framer-motion, GSAP, react-spring, Magic UI motion), count-up numbers, chart load animations, or any motion that carries information. Motion is CSS only, three micro-interactions maximum (ART_DIRECTION, Motion).
17. **[kairos] UI copy in English** (labels, errors, banner, tooltips, print sheet). Every product string is French. Code identifiers and comments may be English per CONVENTIONS.md.
18. **[kairos] Hardcoded number** in a component: a rate, threshold, bracket, CEHR setting, yield or stress magnitude written in TSX rather than read from the tax-rules JSON (SPEC D15b). Engine functions receive the rules object as an argument.
19. **[kairos] Red or green as the only carrier of meaning** (positive/negative, acquired/not acquired, above/below threshold). Colour must be paired with a word or a line. Red is reserved to the legal 300 k€ threshold; green is not in the palette.
20. **[kairos] Oxblood used decoratively** (banner kicker, callout rule, button, table highlight). Oxblood only marks the threshold.
21. **[kairos] Recommendation wording**: « il faut vendre », « je recommande », « la meilleure option », a winner badge on a scenario, a "recommended" label. The CGP alone owns the recommendation (SPEC Non-goals).
22. **[kairos] Silent failure**: an import that drops lines without a report, a parse error coerced to zero, an FX fallback not displayed, a missing rules year substituted without the frozen-rules flag (D9, D11, D12, RULES.md deviation protocol).
23. **[kairos] Network request carrying user data**: any fetch whose URL or body includes lot, context or client values. Only GET reference data (FX, rules update check) is permitted.
24. **[kairos] Third-party runtime asset** (Google Fonts link, CDN script, remote icon font) in the production build. Fonts are self-hosted (DESIGN_SYSTEM §1).
25. **[kairos] Absolute URL route** or deep link that breaks on reload under `/kairos/` on GitHub Pages (SPEC Constraints). Navigation is state-based.
26. **[kairos] Localisation approximated**: « 1,000.50 € » (US separators), « 27/11/2026 » formatted as a US date in prose, straight quotes "like this", a regular space before « % » or « € », « Euro » spelled out in tables.
27. **[kairos] Modal explanation or tooltip as the only place** where a rule or a caveat is stated. Explanations live in the flow (UX_PRINCIPLES §5).
28. **[kairos] Non-advice banner dismissible, collapsed, moved to a footer only, or absent from the print sheet.**
29. **[kairos] Oversized client state loss on reload**: lots or overrides lost without an explicit save path (UX_PRINCIPLES §1).
30. **[kairos] New colour, font family or radius introduced outside the tokens** (DESIGN_SYSTEM §1). Any new token is a design decision recorded in ART_DIRECTION first.
31. **[kairos] Icon library installed without a decision** (lucide-react is the only permitted set, and only when a specific icon is needed; see UI_REFERENCES §6).
32. **[kairos] Component copied from a library with its default styling intact** (gradients, glow, pill shapes, shadows). Any imported pattern is re-written in kairos tokens.

## C. Review checklist (short form)

- Every amount: `Amount` component, tabular, French format, no-break space before the unit.
- Every figure: caption with its basis; frozen or overridden status visible.
- Every colour: from the seven tokens; oxblood only on the 300 k€ threshold.
- Every interactive element: focus visible; text label present.
- Print preview: same figures, same order, banner present, overrides listed.
- No network request with user data; no third-party asset; no animation library.

## D. Escalation

- A violation of B-rules is blocking: the change does not merge until fixed or until the rule itself is changed by a recorded decision in SPEC.md.
- A visual anti-pattern (section A) found in a PR is a major review finding; the producer re-reads ART_DIRECTION before the next iteration.
- Repeated violation of the same rule across two reviews triggers a rule-level check: is the rule unclear, or is the component missing? Fix the component first, not the reviewer's comment.

Governed by SPEC.md D1–D16 · 2026-11-28
