# runwayDefaults.test.ts

Parser cases of the optional `runwayDefaults` block (runway design §8.3):

- the bundled block parses to the built-in copy;
- an absent key leaves `runwayDefaults` undefined and `runwayDefaultsOf` returns the built-in copy;
- a present key wins key by key, the other keys keep their built-in value;
- an unknown key (block or cadence), a non-object block, out-of-range or non-integer values, an invalid month-day and a cliff fraction of 1 or more are refused with the JSON path.
- a month offset (`cliffMonths`, `quarterlyMonths`) above 240 is refused, so the date arithmetic never sees an absurd value.
- D3: `grantMonthDay` "02-29" is refused (runwayDefaults.test.ts:98); "02-28" is accepted (:105).
- D2: `sellableDays` absent keeps 365 (:110); the bounds 0 and 366 are accepted (:115); 367 and 365.5 are refused (:122).
