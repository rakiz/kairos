# INPROGRESS

<!-- Orchestrator-owned in full: sub-agents NEVER edit this file — they return
     progress updates (steps done, blockers) in their factual return, and the
     orchestrator transcribes them. On resume, reconcile every note against
     git before trusting it (committed work is invisible to `git status`) —
     full contract: dev-workflow skill (§1). Holds exactly ONE task. -->

## Current task

None — next: TODO.md Phase 2, « Tolerant generic CSV import » (line 46,
kept for the end per the 2026-11-29 arbitration) or « localStorage
persistence » (line 50).

## Budget

budget: cap=$<X> | per-child=$<Y> | max-children=<Z>
spent: $0 (from the usage ledger; orchestrator-updated)

## Steps

- [ ] (à ouvrir avec la prochaine tâche)

## Delegations

## Decision log

- UX Import close (2026-11-30) : deux vagues fast, un commit (les vagues
  partagent App.tsx/App.md — un commit de la wave 1 seule ne compile pas).
  Wave 1 = onglets Import→Diagnostic→Runway→Comparateur→Scénarios, défaut
  Import (tests : disclaimer ×5 avec aria-current, ordre des onglets épinglé,
  montage par défaut = vue import + PRIVACY_NOTICE via la constante importée,
  cas type derrière un clic Diagnostic). Wave 2 = écran Import par champ
  fail-closed (gl/benefit requis, snapshot ≤2 ByStatus par ordre de nom +
  ≤1 ByBenefitType, rejets nommant la vue détectée, « Remplacé » listé,
  « Écarté, jamais lu » pour les variantes réduites) + bouton cas type avec
  statut visible ; FileRoles + defaultRoles supprimés ; mapper intact.
  480 tests (38 fichiers), build propre. Revues : r1+r2 par vague, 0 majeur,
  tous findings clos (vérifiés file:line). Arbitrages utilisateur : snapshot =
  toutes les vues Détention ; select « Vue » supprimé (fail-closed strict) ;
  statut « Cas type chargé » sur l'écran Import. Détail : entrée DESIGNS
  2026-11-30. Déviations : fieldAccepts(file) (pas la recognition — un
  fichier illisible n'en a pas, accepté en revue) ; R4 EtradeImportView ~87 l.
  (pipeline par champ cohérent, marqueur inline).
- FX livrable 3 close (2026-11-29) : 464 tests (38 fichiers). Contrat
  docs/design-fx-rates.md rev 6 §6/§14 étendu ; DESIGNS.md entrée dédiée.
  Interjection utilisateur en fin de D3 (avant commit) : onglets réordonnés
  + champ par fichier → tâche UX ouverte et close ci-dessus ; l'import CSV
  générique gardé pour la fin. Arbitrage séquencement : finir D3 puis UX.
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
