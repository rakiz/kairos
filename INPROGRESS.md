# INPROGRESS

<!-- Orchestrator-owned in full: sub-agents NEVER edit this file — they return
     progress updates (steps done, blockers) in their factual return, and the
     orchestrator transcribes them. On resume, reconcile every note against
     git before trusting it (committed work is invisible to `git status`) —
     full contract: dev-workflow skill (§1). Holds exactly ONE task. -->

## Current task

**Sale-schedule optimizer** (TODO « Sale-schedule optimizer », objectif
utilisateur 2026-12-01 : « optimiser les ventes pour limiter l'imposition —
éviter trop haut en TMI, éviter la surtaxe des hauts revenus — tout en
passant un maximum de shares MDB en $$$ pour investissement », profils
secure/moyen/risky (D13, défauts 3/5/7) — design pass AVANT toute UI ;
la politique Q3 du Runway (par type vendu entier) sera re-jugée par ce
design). Autre tâche pendante : Import tab UX redesign (« bazarre monstre »).
Base existante : Module 2 Runway livré (design-runway.md rev 3.3, §17
amendements) ; le moteur simulatePlan et les helpers runway sont réutilisables.

## Budget

budget: cap=$<X> | per-child=$<Y> | max-children=<Z>
spent: $0 (from the usage ledger; orchestrator-updated)

## Steps

- [ ] Design (architectural : design producer + revue indépendante avant
  toute implémentation).

## Delegations

- (none yet)

## Decision log

- (session start 2026-12-01: Runway CLOSED — commits W1 4d6447d, W2 ee8d064,
  IMP-5 ffd953e, mapper b351bcb, W3 9a4d35f, clôture+W3b <hash au commit> ;
  620 tests / 49 fichiers ; « strip en tête » abandonné — non reconnu par
  l'utilisateur ; échec partiel ≠ FATAL documenté §7.2 ; l'affichage des
  erreurs par stratégie est reporté au design optimizer.)

## Blockers

None.
