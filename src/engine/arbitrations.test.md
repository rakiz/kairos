# arbitrations.test.ts

Tests for the arbitrations of design-etrade-import §5.9 and the D19 helpers of `cession.ts`.

- Q2: `availableFromDate` after vesting is accepted; the vest-year income is taxed in the year of `vestDate`; a sale before `availableFromDate` is still rejected.
- Q3: `realizedGains` as a table; each year's entry consumes the cap of its own year only.
- Q7: fractional sales accepted within 1e-6 on the aggregate; aggregate above the held shares rejected; zero sale rejected; sale before `horizonStartYear` rejected.
- D19 helpers: holding anniversary including the 29 February rule (H22); budget left (H26, H29); loss netting order (H25).
