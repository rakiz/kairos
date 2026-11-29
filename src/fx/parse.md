# parse.ts

Validates the body of a provider response (FX design §4.1, §4.2 step 7, §8.2). Pure: no fetch, no JSON parsing
(the caller already turned the text into `body`; a non-JSON body is `malformed-response` in the resolver).

- Accepts `{ date, rate, base?, quote? }` plus any extra field (`providers` from `expand=providers`).
- Requires `date` as ISO `yyyy-mm-dd`, not after `requestedDate` (the API resolves non-business days, so the
  effective date is at or before the request); `rate` a finite number strictly above 0.
- `base` and `quote`, when present, must match the pair (`currency`, `EUR`); a mismatch is malformed.
- Returns `{ ok: true, effectiveDate, rate }` or `{ ok: false, kind: "malformed-response" }`; never a partial value.

Tests: `parse.test.ts`, with the probe bodies of §3 as fixtures (no network).
