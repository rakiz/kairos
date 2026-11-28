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
- [ ] Phase 2 wave 1: design tokens (@theme) + fonts self-hosted + restyled
  shell (banner, tabs, placeholders) — visual QA via Playwright screenshot
- [ ] Phase 2 wave 2: lot CRUD UI + ClientContext form + demo dataset
- [ ] Phase 2 wave 3: generic CSV import + E*TRADE parser + JSON export/import
- [ ] Phase 2 wave 4: FX (frankfurter, cache, fallback) + localStorage
  persistence

## Delegations

- `5.1 | phase2 wave1: tokens+fonts+shell restyle | cheap-code | src/ + package.json (fontsource only) | DESIGN_SYSTEM.md contract, direction A | task_id=<pending> | dispatched | return=in-message`
- `4.1 | 3 art directions + mockups | cheap-design | scratch/directions/ | empty | task_id=ses_ddd441ca3ffeMSOmIWFNviLtEk | completed — A/B/C + compare.md, A ratified by user | in-message return`
- `4.2 | 6 design docs (direction A) | cheap-design (resumed) | PRODUCT/ART_DIRECTION/DESIGN_SYSTEM/UX_PRINCIPLES/UI_REFERENCES/ANTI_PATTERNS.md | direction A ratified | task_id=ses_ddd441ca3ffeMSOmIWFNviLtEk | completed — 7 arbitrations by orchestrator | in-message return`

## Decision log

## Blockers

None.
