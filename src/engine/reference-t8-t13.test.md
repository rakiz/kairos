# reference-t8-t13.test.ts

Hand-computed reference cases from design §6, T8 to T13, plus the end-to-end couple case and the T9/T10/T11 rules checks.

- T9: the household tax and the CEHR are tested directly (the design's 439 047.68 is the absolute household tax). A second `simulatePlan` case checks the couple end-to-end: CEHR 23 000 and attributable IR 0 (H12). A plan needs at least one event, so the couple case uses a lot fully sold before the simulation.
- T10: family parts (no half-part cap); the raw 7 059.975 is asserted, not the rounded value.
- T11: rules resolution and the non-mutation of the base object.
- T12 and T13 run through `simulatePlan` for both regimes and check the CSG carry chain.
