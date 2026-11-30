# INPROGRESS

<!-- Orchestrator-owned in full: sub-agents NEVER edit this file — they return
     progress updates (steps done, blockers) in their factual return, and the
     orchestrator transcribes them. On resume, reconcile every note against
     git before trusting it (committed work is invisible to `git status`) —
     full contract: dev-workflow skill (§1). Holds exactly ONE task. -->

## Current task

**UX Import : onglets dans l'ordre du flux + un champ par fichier** (demande
utilisateur 2026-11-29 ; sortie de la wave FX — l'import CSV générique est
gardé pour la fin). Périmètre posé : onglets `Import → Diagnostic → Runway →
Comparateur → Scénarios`, onglet par défaut = **Import**, bouton cas type sur
le même écran (« Import real data, or fake it ») ; à la place de la drop zone
générale : 2 champs requis (G&L étendu, Historique des avantages) + 1 champ
snapshot Holding (1 ou 2 fichiers), le recogniseur valide le contenu de chaque
champ (rejet visible). Version générique CSV : plus tard.

## Budget

budget: cap=$<X> | per-child=$<Y> | max-children=<Z>
spent: $0 (from the usage ledger; orchestrator-updated)

## Steps

- [ ] Design (rouvert par l'interjection — standard, pas de nouveau contrat) :
  écran Import = champs par fichier (rôles `gl`/`benefit` requis, snapshot
  1-ou-2 fichiers) + bouton cas type ; App = ordre des onglets + défaut ;
  réutilisation FileIngest/recognise (la validation de contenu reste la
  source de vérité) ; ce qui arrive à PRIVACY_NOTICE et aux tests existants.
- [ ] (étapes suivantes quand le design converge)

## Delegations

## Decision log

- FX livrable 3 close (2026-11-29) : 464 tests (38 fichiers). Contrat
  docs/design-fx-rates.md rev 6 §6/§14 étendu ; DESIGNS.md entrée dédiée.
  Interjection utilisateur en fin de D3 (avant commit) : onglets réordonnés
  + champ par fichier → nouvelle tâche ouverte ci-dessus ; l'import CSV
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
