# YearsAndSales.tsx

Zone 3 of the completion (design-import-completion-ux §6.2), closed by default under id `zone-years`. Per past-sale year:
a complete year shows its derived `qualifiedGain` (read-only); an incomplete year (R2-B4) asks for its `qualifiedGain`
and an acknowledgement (the only blocking entries here, §4.2 c3). `capitalGains` is an editable hypothesis at 0, with the
notice « sans effet ». Residual post-horizon sales still without a price are listed for their price.

The section heading no longer carries "(bloquant)": only the incomplete-year entries block.

Residual sales are listed from their `residualSalePrice` hypothesis entries, from any manual price, and from any sale still
unpriced (no account price: no default exists, the input is the only way to clear its blocking entry). A defaulted price shows « hypothèse fiscale » and its notice as visible text; a correction
replaces the hypothesis and the mark disappears while the input stays on screen.
