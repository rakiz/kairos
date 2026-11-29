# INPROGRESS

<!-- Orchestrator-owned in full: sub-agents NEVER edit this file — they return
     progress updates (steps done, blockers) in their factual return, and the
     orchestrator transcribes them. On resume, reconcile every note against
     git before trusting it (committed work is invisible to `git status`) —
     full contract: dev-workflow skill (§1). Holds exactly ONE task. -->

## Current task

Next: **Phase 2 — import CSV générique** (TODO.md:44, avec l'export/import
.json local) ou **FX livrable 3** (TODO.md:46bis — conversion de l'aperçu
d'import E*TRADE, petite tâche tracée par la wave 4). Au choix de
l'utilisateur.

## Budget

budget: cap=$<X> | per-child=$<Y> | max-children=<Z>
spent: $0 (from the usage ledger; orchestrator-updated)

## Steps

- [ ] (à écrire au démarrage de la tâche — design step d'abord)

## Delegations

## Decision log

- Wave 4 close (2026-11-29) : commit c883080 (livrable 1 cœur FX) + commit de
  clôture (livrable 2 câblage + TODO/CHANGELOG/DESIGNS). Contrat :
  docs/design-fx-rates.md rev 6 (DESIGNS.md entrée wave 4). 454 tests
  (38 fichiers). Restes traçables : FX livrable 3 (aperçu d'import — ligne
  TODO dédiée) ; O4 formulaire de taux manuel ; export .json du cache (tâche
  CSV:44) ; priceDate à la première tâche simulation ; monthlyAvg différé
  (H11 pending [BOFiP]) ; notices persisted=false et « date future » non
  testées (mineures acceptées en revue r2 D2) ; QA visuelle des légendes FX
  (à adosser au pass accessibilité Phase 4). Arbitrages : O1–O5, F1–F3,
  amendement rev 6 (doc aligné sur l'API implémentée).

## Blockers

None.
