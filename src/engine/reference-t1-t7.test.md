# reference-t1-t7.test.ts

Hand-computed reference cases from design §6, T1 to T7, plus the D16 remaining-shares cases.

- Default configuration from `fixtures.ts`: single, one part, grossOther 60 000 (salary base 54 000), PFU, placeholder scale.
- Each case checks the fields the design names (IR, PS, activity, CEHR, totals, net, CSG carry, CSG applied in N+1 read through the 2027 household base 50 600).
- T3 uses `realizedGains` as a one-entry table (Q3).
- D16: vest-year income and the ESPP discount use `shares - soldShares` (non-qualified RSU 1 000 shares, 300 sold -> salary base 117 000; ESPP 1 000 shares, 300 sold -> discount 14 000).
- Values unchanged by rev 5.12 (T1, T2, T4-T7: no D19 loss or split changes them beyond the PFU budget, which T4/T5 satisfy).
