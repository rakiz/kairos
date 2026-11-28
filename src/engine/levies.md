# levies.ts

Pure social-levy helpers. Each takes the base amount and the rules; no rate is hard-coded.

- `capitalLevies`: PS on the capital gain (`socialLevies.capitalGainsRate`).
- `qualifiedLevies`: PS on the qualified fraction (`socialLevies.qualifiedFractionRate`); the caller picks the base.
- `activityLevies`: CSG/CRDS plus employee contribution on salary-type amounts (`qualifiedOverCap` or `nonQualified`).
