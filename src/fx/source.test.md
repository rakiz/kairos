# source.test.ts

Covers `fxRateUrl`: it builds the exact provider-route URL with the currency lowercased
(`…/providers/ecb/rate/usd/eur?date=…`), never the blended `/rate/` route, and differs from the
plain URL only by the appended `&expand=providers`. Also pins `FX_SERIES_START` to `1999-01-04`.
No network.
