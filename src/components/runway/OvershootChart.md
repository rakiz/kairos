# OvershootChart.tsx

Recharts bar chart of the acquisition gain per computed row (design-runway §7.3, DS §2.5). Props: `rows` (year and gain, gain null on stock-only rows = a gap), `legalThreshold`, `target`, `width`, `height` (explicit, so the chart renders without a measured container).

- One `Bar` in ink, `isAnimationActive={false}`; value labels inside the bar top in paper when the bar is at least 24 px tall, else above in ink.
- Oxblood `ReferenceLine` at the legal threshold (1.5 px, label « Plafond {legal / 1000} k€ »); ink dashed `ReferenceLine` at the target.
- Horizontal-only grid, hair stroke, dashed `2 4`.
- The wrapper is `role="img"` with an aria-label listing the values.
