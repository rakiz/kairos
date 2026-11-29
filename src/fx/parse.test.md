# parse.test.ts

Covers `parseFxResponse` with the probe bodies of FX design §3. Accepts a three-field
`{ date, base, quote, rate }` body, a two-field `{ date, rate }` body, and ignores the extra
`providers` field of the `expand=providers` variant. Rejects as `malformed-response`: a string
or zero rate, a missing or non-ISO date, a date after the requested one, a `base`/`quote` that
does not match the pair, a null body and a captive-portal HTML string. No network.
