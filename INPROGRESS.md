# INPROGRESS

<!-- Orchestrator-owned in full: sub-agents NEVER edit this file — they return
     progress updates (steps done, blockers) in their factual return, and the
     orchestrator transcribes them. On resume, reconcile every note against
     git before trusting it (committed work is invisible to `git status`) —
     full contract: dev-workflow skill (§1). Holds exactly ONE task. -->

## Current task

Next: **Phase 2: Data model, lots & FX** (TODO.md) — UI CRUD lots RSU/ESPP +
ClientContext, demo dataset, CSV/E*TRADE imports, frankfurter FX, persistence.

## Budget

budget: cap=$<X> | per-child=$<Y> | max-children=<Z>
spent: $0 (from the usage ledger; orchestrator-updated)

## Steps

- [x] Design step (Phase 2, art direction): 3 directions explored
  (scratch/directions a/b/c, mockups rendered headless) → **A. Éditorial
  patrimonial selected by the user** (Newsreader + Libre Franklin, ink & cream,
  crimson reserved to the 300 kEUR legal threshold, print-first). Six design
  docs written at root (PRODUCT/ART_DIRECTION/DESIGN_SYSTEM/UX_PRINCIPLES/
  UI_REFERENCES/ANTI_PATTERNS.md). Orchestrator arbitrations: no green in v1;
  crimson ONLY on the 300 kEUR threshold (banner/callout = ink); Recharts +
  lucide-react added by the wave that needs them; fonts self-hosted via
  @fontsource (no Google request at runtime); Newsreader tnum rendering check
  required at first UI wave (fallback: Libre Franklin tabular); "10 s to value"
  = target, not acceptance.
- [x] Phase 2 wave 1: design tokens (@theme) + fonts self-hosted + restyled
  shell (banner, tabs, placeholders) — visual QA via Playwright screenshot
  — commit 4ddbfbc (review: 3 blocking fixed — tab underline Tailwind v4
  order conflict, lining-figures myth busted by fontTools metrics (default
  lining, tnum enough), B18 hard-coded rule figures stripped; dateline,
  opsz-72, disclosure toggle, component tests added; 90 tests green).
- [ ] Phase 2 wave 2: lot CRUD UI + ClientContext form + demo dataset
- [ ] Phase 2 wave 3: generic CSV import + E*TRADE XLSX import (D12 — primary
  sources: G&L_Expanded for sales/vest-FMV on sold lots, HoldingByStatus_
  expanded for tranche-level vest schedule/blocked/next-vest, BenefitHistory
  for ESPP discount) — native XLSX reader (DecompressionStream, no deps),
  crossing by Grant Number, manual completion for the remaining gaps (vest
  FMV of vested-unsold lots). REAL reference files live in samples/etrade/
  (gitignored — NEVER committed; tests use fabricated fixtures + optional
  skipped-in-CI integration test). DESIGN DOC REV 5.9 DONE — round-2 review
  aborted by user, to re-run before implementation.
- [ ] D19 cession-gain regime (LF 2025 per source guide): salary category by
  default, ≤3× performance exception → PFU, no-risk + >2 yr exception —
  design amendment → review → deep(opus) gate → engine impl + reference
  tests recalc (T1/T8/T13 affected). ORDER: D19 BEFORE wave 3 (user call).
- [ ] Phase 2 wave 4: FX (frankfurter, cache, fallback) + localStorage
  persistence

## Delegations

- `5.10 | D19 design amendment (cession regime) | cheap-design (engine doc owner) | docs/design-tax-engine.md | source guide knowledge + D19 | task_id=ses_ddde023beffeYgcCsJbUO40RLF | dispatched | return=in-message`

- `5.8 | wave3 import design doc | cheap-design | docs/design-etrade-import.md + samples/etrade/ (read-only, real files NEVER copied into repo artifacts) | D12 + real E*TRADE exports | task_id=ses_ddd441ca3ffeMSOmIWFNviLtEk | dispatched | return=in-message`

- `5.1 | phase2 wave1: tokens+fonts+shell restyle | cheap-code | src/ + package.json (fontsource only) | DESIGN_SYSTEM.md contract, direction A | task_id=ses_ddd380731ffec1baroq5KYmGOO | completed — 86/86 tests, ANTI_PATTERNS self-review | in-message return`
- `5.2 | wave1 visual fixes (title, dateline) | cheap-code (resumed) | index.html, src/App.tsx | screenshot wave1.png | task_id=ses_ddd380731ffec1baroq5KYmGOO | completed — 86/86 | in-message return`
- `5.3 | wave1 review fixes (3 blocking + 9 minors) | cheap-code (resumed) | src/, ART_DIRECTION.md, DESIGN_SYSTEM.md | review 5-review | task_id=ses_ddd380731ffec1baroq5KYmGOO | completed — 90/90, lining myth busted (fontTools), no false deviation written | in-message return`
- `5-review | wave1 staged diff | cheap-review (fresh) | read-only | staged diff + live render | task_id=ses_ddd352c5affeS5t3kiQzxk6y6d | completed — NO-GO 3 blocking (all fixed 5.3, orchestrator-verified visually) | in-message return`
- `5.4 | phase2 wave2: CRUD lots + ClientContext + demo | cheap-code (fresh) | src/ + package.json (aucune déps prévue) | DESIGN_SYSTEM + UX_PRINCIPLES + types/engine existants | task_id=<pending> | dispatched | return=in-message`
- `4.1 | 3 art directions + mockups | cheap-design | scratch/directions/ | empty | task_id=ses_ddd441ca3ffeMSOmIWFNviLtEk | completed — A/B/C + compare.md, A ratified by user | in-message return`
- `4.2 | 6 design docs (direction A) | cheap-design (resumed) | PRODUCT/ART_DIRECTION/DESIGN_SYSTEM/UX_PRINCIPLES/UI_REFERENCES/ANTI_PATTERNS.md | direction A ratified | task_id=ses_ddd441ca3ffeMSOmIWFNviLtEk | completed — 7 arbitrations by orchestrator | in-message return`

## Decision log

## Blockers

None.
