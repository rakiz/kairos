# demo.ts

« Cas type Tech », the one-click dossier (UX_PRINCIPLES §8, §11). Exports `DEMO_LOTS` and `DEMO_CONTEXT`.

Lots (5):
- `demo-rsu-vested`: RSU qualified, vested (1 200 sh, vest 80, current 110).
- `demo-rsu-unvested`: RSU qualified, not vested (800 sh, vest 2027-09-01). Vest price set to the current
  price (110), since the vest price is unknown; latent gain is nil by construction (hypothesis).
- `demo-rsu-nonqualified`: RSU not qualified, vested (600 sh, vest 90, current 110).
- `demo-espp`: ESPP with payroll-taxed discount (500 sh, purchase 85, market value 100, current 115).
- `demo-rsu-usd`: RSU qualified, vested, currency USD (300 sh, vest 70, current 95). Its stored amounts stay
  in USD; it enters the EUR totals only through the FX conversion (`src/fx/convert.ts`, D11).

Context: single, one part, 180 000 € gross income, ESPP excluded from gross income (required by the
payroll ESPP lot, validate.ts), 900 000 € of wealth outside employer stock (`otherInvestableAssets`),
4 % expected stock growth, default yields from the rules file.
