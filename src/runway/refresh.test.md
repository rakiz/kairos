# refresh.test.ts

Wave-1 refresh cases of the runway design §9.2: RW-27 (cadence shape), RW-6 (594 shares, effective 118 800), RW-6b (one grant's shares and acquisition gain by year), RW-7 (grant rounds to zero, flagged), RW-21 (window profile 475 200 over 2029-2035, span end 2036), RW-24 (grants 2027-2030, 2031 unmodelled), RW-30 (sellable = vest + 365 days), RW-31 (horizon 9 window), and the zero-annual-value case.

- Acquisition gains are read through `simulatePlan` (`acquisitionGain` per year), not recomputed by hand.
- The cadence comes from `runwayDefaultsOf` (the bundled JSON block).

- The refresh input is read from `params.refresh` (single source): `refreshTranches(grantYear, cadence, params, ctx)` and `refreshLots(cadence, params, ctx)` take no separate `RefreshInput` argument (D4).
