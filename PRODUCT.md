# PRODUCT.md — kairos

Status: reference document · Date: 2026-11-28 · Language: EN (UI copy examples in FR)

## Vision

kairos is the Greek word for the opportune moment. In a wealth-management meeting, the opportune moment to act on a concentrated RSU/ESPP position is narrow: the price is known, the tax year is open, and the client is still listening. kairos makes that moment legible. It turns a stock of employer shares into an objective picture: how concentrated the household is, how many lots are still unvested, how the French 300 000 € annual cap on qualified acquisition gains shapes the sale calendar, and what a sell-now decision costs compared with waiting.

kairos does not decide. It shows the mechanics so that the CGP can decide with the client.

## Target user

- **Primary**: a French CGP (conseiller en gestion de patrimoine) running a client meeting, usually with a couple who hold RSU and ESPP from one employer.
- **Secondary**: the same CGP preparing the meeting beforehand, and the client receiving the printed or PDF sheet afterwards.
- Assumed context: financially literate enough to read a cap-table and a tax bracket, not a tax specialist. The tool must be as clear to the client as to the adviser.

## Value proposition

1. **Objectivise concentration**: one headline figure (share of the household's financial wealth held in employer equity) with the RSU-only and RSU+ESPP split.
2. **Show the calendar, not just the price**: a year-by-year sale plan under the 300 000 € cap, with the tax and net proceeds per year (Module 2, SPEC.md Goals).
3. **Compare the two decisions on the same basis**: sell now and reinvest vs. wait for a better price, with the rebound rate needed to catch up (Module 3, D6).
4. **Leave an artefact**: a complete printable sheet (D14) the CGP can attach to a prospecting email, with the assumptions, the frozen-rules flag and the non-advice notice written on it.

## Guardrails (non-negotiable)

- **Pedagogy, never advice.** The non-advice notice is permanent on screen and on the print sheet. Copy describes mechanisms, never recommends an action. The CGP alone owns the recommendation (SPEC.md Non-goals).
- **Every number is a parameter** (D15). No tax rate, threshold or yield is hardcoded in UI code. Overrides are visible and listed on the sheet (D15d, D3).
- **Local-first, absolute.** No backend, no account. The only outbound request is the GET for FX rates (D11), carrying the currency pair and a date derived from the lots or the session day; no other client data leaves the browser, and no amount, identifier, holder or context is ever in a request.
- **Assumptions are visible.** A figure without its hypothesis (year, rules file, frozen-rules flag, FX basis) is a defect (D9, D11).

## Users and contexts

| Context | Device | What must work | Key constraint |
|---|---|---|---|
| Client meeting | Laptop, screen shared or turned toward the client | Read the headline figure from 1 m; switch modules in one click; load a demo dataset in one click | Large figures, no hidden tabs, no modal chains |
| Preparation | Laptop, alone | Enter or import lots (CSV, E*TRADE export D12), review assumptions | Tolerant import, explicit error report |
| After meeting | Print / Save-as-PDF (D14) | A sheet that reads as a finished document, attachable to an email | Same page as the screen, no tabs, no interactive chrome |
| Client at home | Opened PDF | Understand the three scenarios without the adviser | Plain-language explanations next to each figure |

## Product requirements (summary, from SPEC.md and TODO.md)

- Lot management: RSU and ESPP lots, vested and unvested, demo dataset "Cas type Tech", CSV and E*TRADE import, local .json save/load (Phase 2).
- Module 1: concentration ratios, unvested pipeline, accumulation alert vs 300 kEUR, price stress tests (-20 %, -35 %, -50 %, +30 %).
- Module 2: runway under the target cap, years to liquidate, excess remainder, tax and net per year.
- Module 3: sell-now vs wait comparator, three reinvestment profiles (defaults 3 / 5 / 7 %, D13).
- Module 4: three non-prescriptive scenarios and the complete print sheet (D14).
- ESPP pedagogy: discount taxed at purchase, sale gain on purchase-date basis, recurring plan projection (D10).

## Non-goals (product)

- Not a tax return preparer, not a financial planning engine, not a portfolio manager.
- No personalised recommendation, no "best option" ranking, no buy/sell signal.
- No account, sync, sharing link, cloud storage or CRM integration.
- No e-signature, no client-facing portal, no notifications.
- No multi-user or multi-adviser workflow in v1.
- No tax years other than 2026 in v1 (frozen-rules projection only, D9).
- No non-equity assets modelled (e.g. assurance-vie) in v1 (SPEC.md Out of scope).

## Success criteria (observable)

- A CGP can load the demo dataset and open Module 1 in under 10 seconds (proposed target, to be measured).
- Every figure on screen has a visible source line (rules year, frozen flag or assumption).
- The print sheet produced from a given state matches the on-screen figures exactly.
- The only network request is the FX GET (currency pair + lot-derived or session date), no other client value; no request carries an amount, identifier or context (verifiable in browser devtools).

Governed by SPEC.md D1–D16 · 2026-11-28
