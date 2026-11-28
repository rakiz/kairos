# levies.ts

Pure social-levy helpers. Each takes the base amount and the rules; no rate is hard-coded.

- `capitalLevies`: PS on the PFU-eligible gain (`socialLevies.capitalGainsRate`).
- `qualifiedLevies`: PS on the qualified fraction (`socialLevies.qualifiedFractionRate`); the caller picks the base.
- `activityLevies`: CSG/CRDS plus employee contribution on salary-type amounts (`qualifiedOverCap` or `nonQualified`).
- `cessionLevies` (attempt 5.13): D19 salary part, CSG/CRDS plus employee contribution from `cessionRegime.salaryPart` (H24).
