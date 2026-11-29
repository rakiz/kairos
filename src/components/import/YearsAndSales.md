# YearsAndSales.tsx

attempt 9.6: EVERY past-sale year gets a capitalGains input (blocking); a complete year shows its computed qualifiedGain read-only.
Blocking fields §7.4.7 c and d: each incomplete realized-gains year (R2-B4) shows that its qualifiedGain is not
computable (a pre-horizon sale has no price), with an explicit acknowledgement and the user's capital-gains entry; each
post-horizon residual sale with no price takes its price (`residualSalePrice`, keyed `lotId|saleDate`).
attempt 9.5: each incomplete year takes two manual numbers (`qualifiedGainByYear`, `capitalGainsByYear`) and the acknowledgement; labels state that the importer could not compute them (no sale price, manual entry).
