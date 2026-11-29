# INPROGRESS

<!-- Orchestrator-owned in full: sub-agents NEVER edit this file — they return
     progress updates (steps done, blockers) in their factual return, and the
     orchestrator transcribes them. On resume, reconcile every note against
     git before trusting it (committed work is invisible to `git status`) —
     full contract: dev-workflow skill (§1). Holds exactly ONE task. -->

## Current task

Next: **Phase 2 — import CSV générique** (TODO.md) ou **wave 4 FX**
(frankfurter/ECB, cache, fallback, D11 — inputs tax-helper collectés dans le
ledger de la wave 3 : PR #78, direction du taux, jours non-trading, CORS).
Au choix de l'utilisateur.

## Budget

budget: cap=$<X> | per-child=$<Y> | max-children=<Z>
spent: $0 (from the usage ledger; orchestrator-updated)

## Steps

- [ ] (à écrire au démarrage de la tâche — design step d'abord)

## Delegations

## Decision log

- Wave 3 close (2026-11-29) : commit aaff517 (slices 1–2) + commit de clôture
  (slice 3 + docs) ; arbitrages archivés dans DESIGNS.md (entrée wave 3 :
  arb-B5/arb-B6/arb-B7, arb-9.1a, arb-9.2a, arb-9.5). Restes traçables :
  QA visuelle de la vue d'import (à adosser au pass accessibilité Phase 4) ;
  §8 open items (a)–(d) du doc, dont (c) formule capitalGains (owner moteur).
  FX wave 4 : consulter tax-helper (ECB vs frankfurter, CORS, cache PR #78)
  au design step.

## Blockers

None.
