# Amount.tsx

Single rendering path for every amount, percentage, count and date shown in the UI (DESIGN_SYSTEM §2.7,
ANTI_PATTERNS B13). Props: `value` (the number as displayed), `iso` (a date, rendered dd/mm/yyyy),
`unit` (`€`, `%`, `USD`, `sh`, `ans`, or any ISO code), `fractionDigits` (default 0).

- Renders a `span` with `tabular` (tabular-nums) and `whitespace-nowrap`.
- Number through `formatAmount` (fr-FR, U+202F separators); the unit follows a narrow no-break space.
- A percentage is passed already scaled (`value={22.1} unit="%" fractionDigits={1}`).
- Used by LotTable, Diagnostic (captions, counters, dateline) and the forms' hints.
- KeyFigure values are strings built with the same `util/format` helpers, to keep the figure's own unit styling.
Tests: `Amount.test.tsx`.
