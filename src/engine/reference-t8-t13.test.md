# reference-t8-t13.test.ts

Hand-computed reference cases from design §6 (rev 5.12): T8 to T13, plus the couple end-to-end case and the T9/T10/T11 rules checks.

- T8: ESPP discount 0, D19 default is salary (cession salary 50 000, budget 0). Replaces the rev 2.4 PFU-vs-barème comparison.
- T9: household tax and CEHR directly, plus the couple end-to-end (CEHR 23 000, attributable IR 0, H12).
- T10: family parts (no half-part cap); the raw 7 059.975 is asserted.
- T11: rules resolution and the non-mutation of the base object.
- T12 (rev 5.12): realizedCap (total 58 266.53) versus vestBasis (total 53 946.53, loss -20 000 netted on the salary part).
- T13: CSG deduction applied in N+1 (2027 total -1 020; horizon 50 416.53; timing none: 51 436.53).
