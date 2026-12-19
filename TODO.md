# TODO

<!-- Project roadmap: one phase = one block under "Phases", sequential order.
     Each phase has a demonstrable objective (what can be shown at the end of
     it) — no catch-all phases.
     Format contract: TODO.md is the roadmap ONLY — phase blocks with task
     checkboxes, no design detail. Detail lives in INPROGRESS.md (the one
     active task) and SPEC.md (stable decisions). A task checkbox is ticked by
     the orchestrator at task completion, and only when every INPROGRESS step
     is ticked or dropped (dev-workflow skill §1). -->

## Context

Pedagogical RSU/ESPP simulator for a CGP, 100% client-side (GitHub Pages),
French 2026 tax framework. React/Vite/TS/Tailwind/Recharts, Vitest on the tax
engine. Local-first: no backend, no client data transmission beyond the single
documented FX GET (currency pair + lot-derived dates, D11/#23); GET-only
external fetches (FX rates, rules update check) with offline fallbacks that are
always visible, never silent (D11, ANTI_PATTERNS #22). Design
decisions D1–D11 live in SPEC.md.

## Phases

### Phase 1: Foundations — tax engine + deployable shell

Objective: a GitHub Pages deploy showing a placeholder tab, with the typed
2026 tax engine and its hand-computable Vitest reference suite.

Tasks:
- [x] Scaffold Vite + React + TS + Tailwind; `base` for /<repo>/; tab/state navigation (no absolute routes); `.github/workflows/deploy.yml`
- [x] `src/config/tax-rules-2026.json` schema (D1–D5: legalThreshold, scales x householdParts, CEHR + filingStatus, lossTreatment, capitalGainsRegime, fxRateBasis) + typed loader + `schemaVersion`
- [x] Engine core: qualified/non-qualified acquisition gain + capital gain, simulated household income-tax scale (D5), PS/PFU vs barème (D4), loss treatment (D2) — ESPP rules in engine scope (D10)
- [x] Vitest reference tests per docs/design-tax-engine.md §6 (hand-computed cases; Module-3 `P*` deferred to Phase 3)
- [x] Permanent non-advice banner

Out of scope: lot CRUD UI, FX fetch, modules 1–4 UI.

### Phase 2: Data model, lots & FX

Objective: a CGP can enter or import a real client file (RSU + ESPP, USD,
couple) and see it typed, persisted and exportable.

Tasks:
- [x] Discriminated union `Lot = RsuLot | EsppLot` + `ClientContext` (holder, currency, soldShares, availableFromDate = sellable date (vest/release, blackout-aware, D7+Q2), filingStatus, realizedGains per sale year per D1/Q3; yield profiles secure/medium/risky defaults 3/5/7, user-editable per D13)
- [x] CRUD forms + 1-click demo dataset "Cas type Tech" (qualified, non-qualified, ESPP, USD lot)
- [ ] Tolerant generic CSV import (column mapping, decimal comma, `;`/`,` separators, rejected-line report) + local `.json` export/import
- [x] E*TRADE export import (D12): dedicated parser (RSU vesting + ESPP purchase exports), preview with editable mapping, rejected-line report
- [ ] Import tab UX redesign (user 2026-11-30/12-01: « bazarre monstre » — too many things, grouping unclear; the commit gate is opaque: WHAT blocks and WHERE is buried — the failing checks sit folded, blocking vs advisory indistinguishable; duplicate-column mapping not pre-configured (first column should be the default of record); direction: plausible proposed values pre-filled, each clearly marked « to verify », so the CGP can continue as-is for a quick result or spot and correct what matters; the reason for a disabled commit button must be unmissable and name the field's location; post-commit continuity: after validating, the import screen resets and the user believed the loaded dossier was lost (the loaded state must be stated and routed, until localStorage persistence lands — reload still loses it, session-only)) [REOPENED 2026-12-07, user verdict after real use: « 300 cases à cocher avec 0 info » — the per-line acknowledgement of rejected lines (one checkbox per line, no REASON shown) is unusable at real-dossier scale; the W1-W4 gate structure stays, the acknowledgement/reason model must be redesigned: show WHY each line is rejected, group identical reasons, reconsider bulk-ack per group — to be re-designed WITH the user, not decided for them]
- [x] FX rates via frankfurter.dev (ECB provider route, no API key, GET-only) with permanent cache, manual-entry data path, `fxRateBasis` config (D11): core + Diagnostic/forms wiring (docs/design-fx-rates.md deliverables 1-2); manual-rate UI deferred (O4); cache export deferred (see line 44)
- [x] FX conversion of the E*TRADE import preview (D11, docs/design-fx-rates.md deliverable 3): convert the PARSED lines (vest/purchase price at their date, current price at today's rate), not `committedLots`; pass `fx` through `EtradeImportView`/`LotsTable`; reconcile `PRIVACY_NOTICE`, `App.test.tsx:28`, `import.test.tsx:110,122` and the `nonSimulableLots` guard; extend the §14 deviation record
- [ ] localStorage persistence

Out of scope: modules 1–4 computation UI.

### Phase 3: Pedagogical modules 1–4

Objective: the full CGP meeting flow — diagnostic, fiscal runway, sell-now
comparator, scenario comparison, printable sheet.

Tasks:
- [ ] Module 1: concentration ratios, unvested pipeline, accumulation alert, price stress tests
- [ ] Cession-gain regime per D19: salary category by default, ≤3× performance-financière exception → PFU, no-risk + >2 yr holding exception; impacts Modules 2/3/4 numbers [BOFiP]
- [ ] Annual refresh grants (user 2026-11-30, order of magnitude — rough yearly RSU refresh amount, imprecise but pedagogically key): model the yearly refresh vesting feeding the pipeline so Modules 2/3/4 show that NOT selling regularly from the start forces either lots blocked for years or breaching the allowance thresholds into very high TMI brackets; input = annual refresh amount + vest cadence assumption [CGP]
- [x] Module 2: runway (D8 lot ordering + fractioning, D3 target vs legal threshold, D9 frozen-rules flag, separate non-qualified/ESPP sale policy)
- [x] Sale-schedule optimizer (user 2026-12-01, objective statement: minimize TMI exposure and high-income surtax while converting the maximum of shares to invested cash; the yield profiles secure/medium/risky (D13, defaults 3/5/7) drive the long-term simulation of the proceeds) — design pass to scope against Modules 2/3 before any UI [DELIVERED 2026-12-07: Optimiseur tab, DESIGNS entry 2026-12-07; opens Q-D/Q-F/Q-G + R-21 dossier check recorded there]
- [ ] Shared date util: dedupe `addDaysIso` (src/io/hypotheses.ts:53, UTC calendar arithmetic, leap oracle) with `addDays` in src/dates.ts — one shared helper (deferred from the Import-completion review F5, cross-wave)
- [ ] Module 3: sell-now-vs-wait comparator (D6 symmetric net definition, total + annualized rebound)
- [ ] Module 4: 3-scenario comparator + complete-plan PDF export via `@media print` (D14: context, lots, diagnostic, sale plan, charts, explanations, banner, rules filename, simulation date)
- [ ] Importer-side reconciliation: fractional E*TRADE lots rounded+flagged before commit, tranche-aggregate warning (Q7/D12)
- [ ] D15d badge + D19 inputs in lot form (financialPerformance, lossRiskAbsent) + sources links footer (D20)
- [ ] ESPP pedagogy markers (discount taxed at purchase vs gain at sale, D10 recurring plan projection)

Out of scope: anything server-side.

### Phase 5: Module 5 — Donation (dons de titres)

Objective: the CGP can check which lot blocks to donate and see, per block and
in total, the tax avoided (latent capital gain + IR credit), the acquisition
tax possibly still due (D17c), and the net comparison vs "sell then donate
cash" — printable on the D14 sheet.

Tasks:
- [ ] `DonationProfile` config (org profiles, credit rates 66/75 %, income ceiling, `acquisitionGainOnDonation` D17c) + hypotheses [BOFiP]
- [ ] Lot-block selection UI (donation checklist over owned lots) + per-block computation
- [ ] Comparison view: donate vs sell-then-give-cash (net after tax, same D6-style symmetric net treatment)
- [ ] Integration in concentration/scenario views + printable sheet section

Out of scope: fiscal receipt workflow (organisme-side), IFI, dons post-mortem.

### Phase 4: Hardening & release

Objective: production release on GitHub Pages.

Tasks:
- [ ] "Check for updated tax rules" — GET of a ruleset published on the repo (v2 agreement), silent fallback to the bundled JSON
- [ ] Print/PDF QA, accessibility pass, bundle-size check
- [ ] CGP-facing README (usage + legal disclaimer), first release tag

Out of scope: 2027+ tax VALUES (frozen-rules projection only, D9).
