# INPROGRESS

<!-- Orchestrator-owned in full: sub-agents NEVER edit this file — they return
     progress updates (steps done, blockers) in their factual return, and the
     orchestrator transcribes them. On resume, reconcile every note against
     git before trusting it (committed work is invisible to `git status`) —
     full contract: dev-workflow skill (§1). Holds exactly ONE task. -->

## Current task

**Import tab UX redesign — REOPENED (pause 2026-12-07).** Verdict utilisateur
après usage réel : « j'ai genre 300 cases à cocher... avec 0 info » —
l'acquittement par ligne rejetée (une case par ligne, SANS la raison du
rejet) est inutilisable à l'échelle du dossier réel. Ce qui tient : la
structure de gate (deux groupes, l'emplacement nommé, revealField,
continuité Z0, proposition duplicata). Ce qui est raté et à re-concevoir
AVEC l'utilisateur (pas décidé pour lui) : (1) afficher POURQUOI chaque
ligne est rejetée (la raison est l'info morte actuelle) ; (2) regrouper les
raisons identiques (300 lignes = quelques motifs, pas 300 décisions) ;
(3) réouvrir l'arbitrage Q2 (pas d'acquittement groupé) à la lumière de
l'échelle — un ack par groupe de raisons identiques est probablement la
bonne sémantique. La tâche est en PAUSE : ne rien dispatcher au retour sans
le feu vert de l'utilisateur.

## Budget

budget: cap=$<X> | per-child=$<Y> | max-children=<Z>
spent: $0 (from the usage ledger; orchestrator-updated)

## Steps

- [ ] Re-design du modèle raison/acquittement (principe arrêté au retour
  utilisateur 2026-12-07 : « on ne demande pas à un humain de confirmer
  300 fois le fonctionnement d'une machine ») — EN PAUSE :
  1. La RAISON du rejet est affichée sur chaque ligne (raison mécanique du
     mapper : colonne manquante, quantité illisible, ligne hors famille…).
     Une ligne sans raison affichée = info morte, interdit.
  2. Les rejets identiques sont un RAPPORT, pas une file de décisions :
     regroupés par motif (« 287 lignes non lues pour 2 raisons »), UN
     acquittement par motif, éventuellement zéro si le motif est
     auto-classifiable sans ambiguïté.
  3. Une case à cocher = un JUGEMENT humain (les 3 bloquants dossier réel,
     une ligne que l'outil ne peut pas classer). Sinon la case n'existe pas.
  4. L'acquittement groupé par motif remplace la décision Q2 (sa lettre
     « pas d'acquittement groupé » visait les propositions « à vérifier » —
     qui restent individuelles ; les rejets mécaniques ne sont pas des
     propositions).
  5. (2026-12-07, user : « je n'ai toujours AUCUNE idée de ce que je suis en
     train de faire, c'est incompréhensible cette interface ») LA COUCHE
     PROFONDE — l'écran ne raconte pas ce qui se passe ; le vocabulaire
     (« contrôles en écart », « acquitter », « éléments bloquants »,
     « hypothèses ») est interne, pas des réponses. Exigence : à tout instant
     l'écran répond en français plain aux quatre questions — qu'est-ce que
     j'ai donné / qu'est-ce que l'outil en a compris / qu'est-ce qui manque /
     que se passe-t-il si je valide. Une passe LANGUE complète (les libellés
     nomment l'action et l'état, pas le mécanisme) s'ajoute au re-design ;
     la structure de zones ne vaut rien sans elle.

## Delegations

- (aucune)

## Decision log

- (2026-12-07, user, PAUSE) « j'en peux plus de toi qui fait n'importe quoi.
  j'ai genre 300 cases a cocher... avec 0 info... franchement, c'est ca ton
  ergonomie? » — exemple rendu : « Ligne rejetée : BenefitHistory_Expanded.xlsx
  — Restricted Stock, ligne 204. / Voir dans les rejets et conflits / J'ai
  pris connaissance de cette ligne. » La ligne nomme l'endroit mais pas la
  raison ; 300 cases une par une est le mandat inverse de l'ergonomie
  demandée.
- (2026-12-07, user, relance) « c'est tout? ça te dérange pas de me demander
  de cocher 300 cases? » — la réponse tient en un principe : une case à
  cocher = un jugement humain ; les rejets mécaniques identiques sont un
  rapport (raison affichée, regroupés par motif, un acquittement par motif),
  pas une file de décisions. Q2 revisitée sur cette base au retour. Tâche
  rouverte (TODO décochée), livraison W1-W4 conservée partiellement
  (structure), modèle raison/acquittement à refaire selon le principe ci-dessus.

## Blockers

None.
