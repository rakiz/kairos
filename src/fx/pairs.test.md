# pairs.test.ts

Covers `requiredRateDates` and `requiredPairs` on hand-built RSU/ESPP lots. An EUR lot, a D19
amount without a date and a non-zero D19 budget need no rate; a USD lot needs its acquisition
date and today, collapsed when they coincide. `requiredPairs` deduplicates the pairs over the
dossier and is empty for an all-EUR dossier.
