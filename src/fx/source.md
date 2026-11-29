# source.ts (and source review)

Companion of `source.ts`. Holds the source facts and the review that justifies a permanent cache for
the provider route. FX design §3 and §13 task 1.

## Constants and URL

- `FX_API_BASE` = `https://api.frankfurter.dev/v2` (v1 `frankfurter.app` is retired by SPEC 6b).
- `FX_PROVIDER` = `ecb`; `FX_SERIES_START` = `1999-01-04` (a source fact, not a tax value).
- `fxRateUrl(currency, date, { expandProviders? })` builds
  `…/providers/ecb/rate/{currency lowercase}/eur?date=YYYY-MM-DD`, with `&expand=providers` when asked.

## Review A1a / A2 / A3 (verified 2026-11-29 by the orchestrator, source frankfurter.dev/methodology/)

- "Frankfurter never edits or deletes raw provider observations." Raw ECB publications are not revised.
- Historical revisions (spike screening, carry-forward, outlier screening, recency weighting, peg
  anchoring, backfill) touch only the blended route. "Scoping with providers bypasses them."
- The methodology recommends an audit with "query a single official provider" and storing rate and date:
  this is the design.
- ECB publication happens around 16:00 CET.
- Conclusion: a permanent cache is safe for the provider route.

## Probes (2026-11-29)

- `?date=1999-01-02` returns HTTP 404 (the series starts 1999-01-04).
- Saturday 2026-11-28 returns `{"date":"2026-11-27","base":"USD","quote":"EUR","rate":0.91266}`:
  the API resolves non-business days, the effective date is the publication date.
- CDN: `cache-control: public, max-age=86400, stale-while-revalidate=86400`. The edge may serve a
  pre-publication body for a day, which is why a recent date is a projection, not a final alias.
