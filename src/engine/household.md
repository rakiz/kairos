# household.ts

Pure household-level tax functions.

- `scaleTaxPerPart` / `householdIncomeTax(taxable, parts, _filing, rules)`: progressive scale applied per part, then multiplied by the number of parts (H14: no half-part cap). `_filing` is the design §3 signature; it is not read in Phase 1 (the underscore keeps `noUnusedParameters` quiet until the Phase 2+ family rules use it).
- `salaryBase(grossOther, nonQualified, overCap, espp, cessionSalary, rules)`: salary base after the flat professional deduction (`incomeTax.flatProfessionalDeductionRate`); ESPP and the D19 cession salary part are added undeducted (S7, H24).
- `marginalRate`: TMI of the bracket containing a per-part income (D5).
- `cehr`: exceptional high-income contribution on the reference income, marginal bands per filing status (H5, H17).
