# INPROGRESS

<!-- Orchestrator-owned in full: sub-agents NEVER edit this file — they return
     progress updates (steps done, blockers) in their factual return, and the
     orchestrator transcribes them. On resume, reconcile every note against
     git before trusting it (committed work is invisible to `git status`) —
     full contract: dev-workflow skill (§1). Holds exactly ONE task. -->

## Current task

**Runway (Module 2) — le conseil de vente sur un dossier E*TRADE réel**
(demande utilisateur 2026-11-30 : « être capable de me conseiller sur mes
actions de chez E*TRADE, le reste on verra après » — le générique CSV est
dépriorisé). Périmètre arbitré : Module 2 SEUL (D8 ordre des lots +
fractionnement, D3 objectif vs seuil légal, D9 drapeau règles gelées,
politique de vente distincte non-qualifié/ESPP) AVEC le refresh annuel inclus
(montant annuel = ordre de grandeur, hypothèse [CGP]) — la thèse pédagogique
de l'utilisateur : ne pas vendre régulièrement dès le début force soit des
lots bloqués longtemps, soit le dépassement des seuils d'abattement → TMI
très hautes. Comparateur (D6) et Scénarios : tâches suivantes.

## Budget

budget: cap=$<X> | per-child=$<Y> | max-children=<Z>
spent: $0 (from the usage ledger; orchestrator-updated)

## Steps

- [x] Design (convergée 2026-11-30 — docs/design-runway.md rev 3.1, commit
  d2ff2a7 ; architectural : cheap-design + 2 rounds de revue indépendante,
  r2 = NO-GO borné → prescriptions N1-N13 appliquées verbatim, borne de
  revue atteinte). Arbitrages utilisateur : Recharts 3.11.3 (discipline
  zéro-SERVEUR, pas zéro-dep — correction utilisateur), défauts 10 ans /
  3 ans / 15 juin, 15 mars+15 sept acceptés, ESPP + non-qualifié vendus en
  entier à la 1re année vendable (la politique par type gagne sur l'attente).
  Thèse pédagogique scopée au canal plafond ; le canal D19 est affiché par
  stratégie (l'exception sans-risque+2 ans peut rendre l'attente moins
  chère — moteur vérifié). Restent bloquants : rien — lecture seule ; les
  erreurs de validation fatales vs signalées sont nommées (RW-26).
- [x] Wave 1 (RIGOROUS) — pur : parseur + refresh CLIF + schedule. (
  561/44 verts, build 0, src/engine ZERO diff ; commit 4d6447d ; revues
  r1 14 mineurs corrigés + r2 fraîche : committable, 9 mineurs reportés
  wave 2 — D1 group split AVANT tout épinglage fiscal.)
- [ ] IMP-5 (fast, prérequis de l'UI runway) — défaut sellable = vest+365 j
  ([CGP] vérifié données) côté complétion : hypotheses.ts + assemble.ts:126-132
  + tests repinés (assemble.test.ts:159/:82, hypotheses.test.ts:23/:72-73/:90,
  ImportCompletion.test.tsx blackout).
- [ ] Wave 2 (RIGOROUS) — projection + métriques : rows = horizon ∩ span
  moteur, ré-dérivation D19 (helpers exportés, oracle d'accord avec
  cessionSalaryGain/cessionPfuGain), métriques (totalTaxHorizon, maxTmi,
  overshootYears, blockedStock, residualHeldAtEnd, pendingCsgCarry),
  stratégies A/B1/B2. Zéro diff moteur vérifié. Oracles RW-6/7/18b/21/24 +
  RW-27..31 + RW-32 re-dérivés AVANT épinglage. PRÉ-REQUIS W2 (revue r1 W1) :
  D1 group split (une seule liste de candidats ou précédence documentée +pin),
  D2 sellableDays borné, D3 grant 02-29, D4 input refresh dupliqué, D8 tax
  half de RW-2 épinglée, D9 RW-18b via refreshTranches, D7 refreshWindow
  pin. Vert = suite + build.
- [ ] Wave 3 (fast) — UI + recharts 3.11.3 (seule install, avec son
  consommateur) : Runway.tsx remplace le placeholder, résumé + disclosure,
  labels DS §2.5 (Plafond depuis rules.legalThreshold), hypotheses des lots
  affichées, « non simulé » avec raison, flag « revenu hors RSU non
  renseigné », copy non-advisory (RW-12).
- [ ] Clôture : CHANGELOG, DESIGNS, reset INPROGRESS, DESIGN_SYSTEM.md:5.

## Delegations

- 1. cheap-design — done — docs/design-runway.md rev 1 (344 l.) : contrat
  lecture seule, zéro calcul fiscal neuf, 3 stratégies, hypothèses H30+.
  Questions Q1-Q3 soumises (Recharts, défauts, politique par type).
- 1.2 cheap-design — done (attempt 1.2, même task_id) — rev 2 (362 l.) :
  Recharts adopté (correction utilisateur : zéro-serveur, pas zéro-dep),
  défauts acceptés, H36a/b scindés, R-i/R-g (bundle, rollback W3).
- 2. cheap-design-review r1 — done (task_id ses_dd29fba11ffeUg9pq4SbCKA23E)
  — NO-GO conditionnel : architecture approuvée ; 5 bloquants (B1 soldShares
  absent — le moteur jetterait ; B2 room sans realizedGains — 137 219,85 ;
  B3 sémantique refresh fausse — base = prix de vest, cap consommé à la
  vente, prix de référence non nommé ; B4 thèse RENVERSÉE par l'exception
  D19 — 201 419,85 vs 171 236,53 ; B5 span moteur < horizon 10 ans) + W1-W9.
  Oracles §9 re-dérivés à l'identique (RW-8/9/10, échelle IR). Harness
  exécuté hors repo.
- 1.3 cheap-design — done (attempt 1.3, même task_id) — rev 3 (471 l.) :
  B1-B5 + W1-W9 traités (§3.7 D19 par stratégie, room = max(0, target−prior),
  H42 prix de référence, span rule, oracles RW-14 à RW-26).
- 3. cheap-design-review r2 — done (task_id ses_dd2958f38ffeTP2909bVZM2kfZ)
  — NO-GO borné (pas de re-design) : N1 (copie moteur doit garder le
  soldShares du dossier — sinon chaque projection jette et corrompt le
  budget D19), N2 (source des champs D19 à trancher → ré-derive via helpers
  exportés), N3 (rows = horizon ∩ span ; totalTaxHorizon 148 654,38),
  N4 (fenêtre refresh start+1..horizon−2), N5 (politique par type > attente),
  N6/N7 (paire W1 orpheline → 118 119,85 vs 187 519,85 ; ordre D8 = même
  date de vente) + nits N8-N13. Oracles re-vérifiés par son propre probe.
- 1.4 cheap-design — done (attempt 1.4, même task_id) — rev 3.1 (524 l.) :
  N1-N13 appliqués (liste de sections dans le retour). Gate design : PASSED
  (r1 → fix → r2 borné → prescriptions appliquées verbatim ; borne de revue).
- COMMIT design (2026-11-30) : d2ff2a7 (doc + ligne TODO refresh) — hook vert.
- 4. strong-code W1 (RIGOROUS) — attempt 4.1 (task_id ses_dd26c28b9ffegMEjiQOhHb9h3e)
  : RETOUR VIDE (budget épuisé en dérivation, zéro write) — recovery §7 :
  1 resume-for-facts (4.1b) = sauvetage du contrat dérivé (décisions +
  ambiguïtés résolues, oracles re-calculés à la main) ; reroute §7-i vers
  cheap-code avec brief de sauvetage réduit.
- 4.2 cheap-code W1 (RIGOROUS) — done (attempt 4.2, task_id ses_dd25e53d0ffeYzSmRerjdJ3Gu0)
  — transcription + tests : 549/43, build 0, garde moteur vide ; déviations
  déclarées (H42 année de référence, waiting reason, quarterlyTranches ≤ 60,
  floor entier, params/dates hors liste §12).
- 5. cheap-review W1 r1 — done (task_id ses_dd257c9efffe4scLdYFvX1TwED)
  — SOUND committable ; 14 mineurs (bornes params, oracles manquants, H42
  wording, registre H30-H44, per-type ordering) ; totaux reproduits.
- 4.3 cheap-code W1 (RIGOROUS) — done (attempt 4.3, même task_id) — 14
  mineurs appliqués (bornes, oracles blindés, registre 46 hypothèses,
  .gitignore scratch/, doc H42/signatures/arbre) — 561/44, build 0, garde OK.
- 6. cheap-review W1 r2 — done (task_id ses_dd2501a30ffe2Pym0VjAxs4FZS)
  — SOUND COMMITTABLE ; 14/14 fermés ; 9 mineurs delta (D1 group split à
  trancher AVANT les oracles fiscaux W2 ; D2-D4 robustesse config ; D5-D9
  doc/épinglages) — reportés dans la brief W2. Pas de round 3 (borne).
- COMMIT W1 (2026-11-30) : 4d6447d — hook vert ; gate post-commit OK (33
  fichiers = liste rapportée).
- 7. cheap-code W2 (RIGOROUS) — done (attempt 7, task_id ses_dd2366b5cffeSek5R8g2bWCWrs)
  — project/d19/compare/advice + types complétés, 111 tests scoped verts,
  tsc clean, zéro diff src/engine, package.json intact ; D1-D9 fermés
  (D2 borné 0..366, D3 02-29 rejeté, D4 signature params.refresh, D8/D9/D7/D1
  pins). Déviations déclarées : D4 signature vs design §3.2 ; span via sortie
  simulatePlan (horizonOf privé) ; pendingCsgCarry signé (−1 020) ;
  lossRiskAbsent true-manual non émis ; RW-8 composants ir/ps/cehr non épinglés
  (absents de StrategyYear) ; RW-20 probes review non reconstitués (inputs
  absents du design) — what-if épinglé à la place. Gh squellette.
- 8. cheap-code IMP-5 (fast) — done (attempt 8, task_id ses_dd23652d4ffeQAGX0XzTyhno3P)
  — hypotheses.ts (NOTICE split, addDaysIso + oracles), assemble.ts
  (sellableOf par kind), tests repinés + fixture ; 254 tests scoped verts ;
  e-ESPP verbatim du doc (le brief différait). 8.2 (même task_id) : stop
  correct sans deviner — la copie par kind du §6.1:216 exige un décompte
  par kind absent d'ImportSummary (summaryOf) ; autorisé par l'orchestrateur
  (mécanisme interne, la copie est le contrat) → 8.3.
- BUILD+GATE croisés (worktree W2+IMP-5, post 7/8) : npm test 599/48 vert ;
  npm run build vert (exit 0).
- 9. cheap-review W2 r1 — done (task_id ses_dd230e72effeG55itNRPn3FGPB) —
  COMMUTABLE, 0 bloquant, 5/5 totaux reproduits ; worth fixing : F2 assertion
  RW-12 vide (advice.test.ts:20), F5 hypothèse pendingCsgCarry à documenter
  (project.ts:188 — CEHR/autres revenus), F6 provenance D19 à scoper aux
  ventes de l'année (d19.ts:50), F11-F13 compagnons périmés
  (parseTaxRules.md, runwayDefaults.test.md, schedule.test.md) ; amendement
  design §3.2/§9.3/§9.4 reporté à la clôture W4. → 7.2 puis r2 fraîche.
- 7.2 cheap-code W2 — done (même task_id) — F2/F5/F6/F11-F13 appliqués ;
  112 tests scoped (nouveau pin D19), tsc 0.
- 10. cheap-review W2 r2 (fraîche, ses_dd2285d2effe3siJKV5aI3uEMd) — done —
  COMMUTABLE, 4/4 totaux reproduits, 4/4 fermetures vérifiées (F5 re-dérivée
  indépendamment, F6 preuve rouge/vert), tous les oracles W2 §9 épinglés,
  RULES R1-R10 clean, 0 bloquant. Suivis tracés : N1 StrategyYear sans
  ir/ps/levies/cehr/net (§7.2 item 8) → PRÉREQUIS brief W3 (étendre depuis
  YearTaxResult, R2-clean, ou amender §7.2) ; N2 labels D1/D2/D3 (ids de
  revue) à qualifier « (revue W1) » vs ids de SPEC → clôture W4 ; N3 span
  dégénéré plan vide (project.ts:176) à documenter → clôture W4 ; F1-amend
  design §3.2/§9.3/§9.4 → clôture W4. Wave 2 GELÉE en l'état (pas de 3e
  round).
- 8.2/8.3 cheap-code IMP-5 — done (même task_id) — 8.2 stop correct (compte
  par kind absent d'ImportSummary) ; autorisé orchestrateur ; 8.3 appliqué
  (availableFromByLotKind, 2 lignes par kind, tests repinés).
- 11. cheap-review IMP-5 r1 (fraîche, ses_dd228488bffeRKBE4da4dg0mM1) — done —
  COMMUTABLE, 0 bloquant, 3/3 totaux reproduits, copie §5.3/§6.1 verbatim,
  intégration dossier réel non régressée (A2 OK). F2 prédicat kind partagé
  (préfixe ESPP: en 3 endroits) + F3 compagnons .md périmés ×5 → 8.4.
  F4 CHANGELOG/DESIGNS → clôture. F5 addDaysIso ≡ dates.ts addDays → suivi
  util partagé (cross-wave, reporté). F1 DÉCISION UTILISATEUR : mapper
  etrade.ts:845-855 préfère Release Date (≈ vest sur les 25 lignes bloquées
  réelles) à First Sellable Date → 31/78 lots RSU réels gardent
  availableFromDate = vest, la règle rev 5 ne les atteint pas ; trancher
  avant W3 (mapper vs scission documentée).
- DÉPASSEMENT IMP-5 déclaré (fast = impl + 1 revue ; 4 dispatches + revue) :
  cause = brief initial sous-scopé (HypothesisSummary omis, §13:412) + gap
  design (« copy only » sans le décompte par kind) + staleness révélée par
  la revue. Aucun churn producteur.
- 12. cheap-review IMP-5 §6 (gate commit, ses_dd207473bffeUvnGjogT7VvPxJ) —
  done — COMMUTABLE ; 601/48 + tsc 0 reproduits ; F2 vérifié rouge/vert
  (le pin adverse échoue sur l'ancien préfixe) ; F3 5/6 → 1 worth-fixing
  (assemble.test.md:9-10 clause acquisition date périmée) + 2 mineurs pris ;
  delta 8.5 relu par l'orchestrateur (3 lignes doc).
- COMMIT W2 (2026-11-30) : ee8d064 — hook vert (1 rejet hook : compagnon
  refresh.test.md non stagé, corrigé) ; gate post-commit OK (29 fichiers,
  601/48 re-exécuté).
- COMMIT IMP-5 (2026-11-30) : ffd953e — hook vert ; gate post-commit OK
  (16 fichiers, 601/48 re-exécuté).
- DÉCISIONS UTILISATEUR (2026-11-30) : F1 = vague mapper dédiée (Release
  Date SORT de la chaîne sellable — First Sellable seul, défaut sinon) ;
  commits = 1 par vague.
- 13. cheap-code vague mapper (fast) — done (attempt 13, task_id
  ses_dd1fb77aeffehdionHlc7Dd5wF) — etrade.ts : First Sellable SEUL dans la
  chaîne sellable (Release/Transferable sortent ; parses gardés comme gardes
  d'en-tête/cellule) ; design-etrade-import.md:119 amendé. 13.2 (même
  task_id, étendue autorisée) : repins assemble/completion (compte total 7,
  hypothèse released tranche 2025-05-15, {RSU:2, ESPP:1}) ; 13.3 : repin
  résumé « 2 lots RSU » (ImportCompletion.test.tsx:206 — mon brief avait
  omis le composant). 205 scoped (10 intégration, non skippées), tsc 0 ;
  gate complet 601/48 + build verts.
- DÉPASSEMENT vague mapper déclaré (fast = impl + 1 revue ; 13 + 13.2 +
  13.3 + revue + 13.4 à venir) : cause = listes de fichiers du brief
  sous-scopées à chaque extension (fixture, composant, docs croisées) —
  motif récurrent de la session, à corriger à la brief W3 (inventaire
  complet des consommateurs AVANT le dispatch).
- 14. cheap-review vague mapper r1 (fraîche, ses_dd1f8929bffeFvFWpFVmUUsNJ9)
  — done — COMMUTABLE, 4/4 totaux reproduits (255 = union io+import),
  acceptance prouvée inchangée (gardes en-tête + cellule intacts), aucun
  consommateur des champs retirés hors src/io. Worth fixing : gardes
  Release/Transferable non épinglées (etrade.test.ts — 1 test), 3 docs/
  compagnons périmés (completion.test.md:9, design-import-completion-ux.md
  :3+:42, design-tax-engine.md:238), commentaire fixture
  (cleanDossier.ts:70) + mineurs 7/8/9/10. → 13.4.

## Decision log

- UX Import 2 close (2026-11-30) : 4 vagues (W1 RIGOROUS strong-code :
  contrat assembleur défaut+notice, 76343eb ; W2 fast : persistance + résumé
  par kind, 36b5561 ; W3 fast — DÉPASSEMENT déclaré, see ledger : UI
  regroupée, 2efb43d ; W4 fast : captions Diagnostic + SUPERSEDED) — 514
  tests / 40 fichiers, build propre. Contrat : docs/design-import-completion-ux.md
  rev 4 (architectural : design producer + 2 rounds de revue indépendante,
  GO conditionnel atteint) ; SUPERSEDED dans design-etrade-import.md. Sur le
  dossier réel : 3 bloquants restants (qualifiedGain 2023 + ack + 1 addend),
  ~72 hypothèses dont 6 fiscales, 31 « proposé » — valeurs dérivées du code
  et confirmées par exécution (revue r1). Déviations : HypothesisEntry/
  kinds (D2 approuvé), capitalGains 0 (D3 approuvé), grant-date = premier
  vest (Q-C), D1 différé (colonne Qualified Plan? vide 0/25), R4 sur
  LotTable.tsx (~68 l., préexistant). Arbitrages utilisateur : tout en
  défaut+notice (qualification incluse, action groupée), sellable par
  hypothèse + caveat blackout au résumé, ack des contrôles conservé, fenêtres
  de vente trimestrielles = raffinement différé ([CGP], §9 du doc).
- UX Import close (2026-11-30) : deux vagues fast, un commit 750fcd9 (les
  vagues partagent App.tsx/App.md — un commit de la wave 1 seule ne compile
  pas). Wave 1 = onglets Import→Diagnostic→Runway→Comparateur→Scénarios,
  défaut Import (tests : disclaimer ×5 avec aria-current, ordre des onglets
  épinglé, montage par défaut = vue import + PRIVACY_NOTICE via la constante
  importée, cas type derrière un clic Diagnostic). Wave 2 = écran Import par
  champ fail-closed (gl/benefit requis, snapshot ≤2 ByStatus par ordre de nom
  + ≤1 ByBenefitType, rejets nommant la vue détectée, « Remplacé » listé,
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
