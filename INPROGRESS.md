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

- [x] Design (architectural : design producer + revues indépendantes avant
  toute implémentation) — CLOS sur rev 6 (485 lignes après fix mécaniques
  M-1/M-4/M-5/M-6 de la revue de commit) : r1 MAJOR → fix →
  r2 SOUND WITH MINORS → fix → delta r2-bis MAJOR D-1 → fix → DEEP
  (demande user U5) MAJOR F-1..F-3 + 6 mineurs → fix rev 6. Gate passé.
  - [x] 1. Design producer → `docs/design-sale-optimizer.md`.
  - [x] 2. Revues indépendantes (instances fraîches) : r1, r2, r2-bis, deep.
  - [x] 3. Briefing design + choix user (U1-U5 ; Q-A/Q-B/Q-C closes, Q-H
    décidée par design ; Q-D/Q-E/Q-F/Q-G OPEN avec défauts appliqués —
    Q-E « onglet après Runway » conditionne la vague O3).
- [ ] Implémentation (contrat rigoureux ; U4). Vagues §15 du design :
  - [ ] S. Spike timing (jetable, non commité) : t_eval mesuré sur span
    post-liquidation (12 lignes, g=0.07), reproduction (1.07)^9, vérif
    acquisitionYear RW-1, recherche du fixture de divergence OPT-19,
    check stock réel vs 6·target (R-21) ; gèle les défauts §8.1.
  - [ ] O0. B5 Runway : ligne d'erreur par stratégie (copie seule).
  - [ ] O1. Config + types + buildSchedule mode plan (export saleDateIn).
  - [ ] O2. CŒUR (rung strong) : métrique W_r + recherche locale + oracles
    OPT-1..OPT-19 (OPT-19(b) : fixture trouvé en vague S).
  - [ ] O3. Onglet Optimiseur (UI, §9 ; après Q-E).
  - [ ] O4. Panneau paramètres avancés + finitions + entrée DESIGNS.

## Delegations

- 1. Design « Sale-schedule optimizer » → cheap-design — écrire
  docs/design-sale-optimizer.md (design only). DONE (ses_dc3f501aeffer0Cj42poz5lNoW,
  attempt 1) : doc 317 lignes rev 1 ; recherche locale par coordonnées depuis
  2 seeds, pas [0/.25/.5/.75/1/1.25/1.5] + « tout vendre » ; métrique W_r =
  Σ netProceeds·(1+r)^(E−y) avec plancher de conversion ; enveloppe les 3
  stratégies Runway comme candidates ; R10 conservé par défaut mais non
  contraignant hors Runway ; B5 réglé (ligne d'erreur par stratégie, throw
  d'un candidat = FATAL pour son profil) ; zéro diff engine, src/optimizer/
  nouveau + onglet Optimiseur ; 6 questions ouvertes §13 avec défauts.
- 2. Revue design indépendante → cheap-design-review (instance fraîche,
  read-only) sur docs/design-sale-optimizer.md. DONE r1
  (ses_dc3ef92b6ffeFAGc5HoP9i3R6T) : verdict MAJOR FINDINGS (R-1..R-5),
  14 mineurs ; >30 citations revérifiées, exactes sauf oracle R-6. Fix round
  requis avant re-revue r2 (instance fraîche).
- 1.2 Fix design (round 2) → cheap-design (RESUME ses_dc3f501aeffer0Cj42poz5lNoW)
  — réviser le doc en rev 2 : R-1..R-5 + mineurs, décisions U1/U2. DONE
  (1er resume ABORT infra, zéro écriture vérifié ; retry OK) : rev 2,
  378 lignes ; plancher supprimé (§3.5), garde-fous CGP « éviter CEHR » /
  « plafond TMI » en filtres durs optionnels (§3.6, OPT-13), W_r sur
  ensemble de lignes fixe [start, E+1] et candidats Runway scorés via
  simulatePlan (§3.1-3.2, OPT-15), clamp candidats [max(sellable,session),E]
  (§4.2, OPT-9c), budget par seed 1500 ≥ borne 728, worst case 9003, spike
  timing = vague S avant gel des défauts (§15) ; 14 mineurs clos (détail
  retour attempt 1.2) ; §13 : 7 questions ouvertes Q-A..Q-G avec défauts ;
  §14 : DV-1 (D15 schemaVersion 1), DV-2 (F2 par profil), DV-4 (édits
  Runway additifs listés).
- 2. Revue design r2 (instance fraîche, read-only) sur rev 2 — vérifier
  clôture R-1..R-19 + non-régression. DONE r2 (ses_dc3db897bffeSpxBjoVcSVlXmN)
  : verdict SOUND WITH MINORS, aucun nouveau majeur ; 5/5 majeurs clos,
  18/19 mineurs clos ; 9 nouveaux mineurs (N-1..N-10, dont 2 citations
  erronées) ; DV-1/DV-2 jugées acceptables ; 4 fix requis avant
  implémentation (N-1 invariant row-set + OPT-15, N-4 « N+1 row » 3 sens,
  N-3 reuse ladder + marginalRate, N-2/N-10 cross-refs/citations).
- 1.3 Fix mineurs r2 → cheap-design (RESUME abort infra ×1 → instance
  fraîche ses_dc3d22439ffenem7I8wFa5pmtz) — appliquer N-1..N-10. DONE :
  rev 3, 424 lignes ; N-1..N-10 appliqués + ajout divulgué : P1/H53
  (lemme zéro-contribution faux pour CEHR — non attribuable par ligne,
  year.ts:119-127 — d'où precondition P1), flag F5, DV-5 (fallback
  budget), §6.6 reuse ladder (refreshLots, sessionYear, priceFactor,
  marginalRate, saleDateIn à exporter) ; N-6 « cap par profil » assuré
  par le budget d'évaluations, pas un timer (déterminisme OPT-6).
  DESIGN GATE PASSÉ (rev 3).
- 1.4 Amendement U3 → cheap-design (RESUME ses_dc3d22439ffenem7I8wFa5pmtz)
  — palier glissant + prix + pression conversion. DONE : rev 4, 456 lignes.
  DÉFAUT TROUVÉ au passage : rev 3 excluait le résidu de W ⇒ métrique
  aveugle à prix-vs-r (la logique U1 ne tenait plus) ; corrigé DV-6 =
  liquidation terminale scorée au 1/1 E+1 (hors palier/garde-fous/figures
  du plan), RS étendu [start, E+2] ; palier glissant maxYearShare·S_y
  (défaut 0.25, H47) ; prix : v1 garde le chemin unique H31 (O17, §3.9 —
  priceFactor monotone, scénario crash = Module 1/3, pas dupliqué) ;
  Q-A/Q-B closes (CEHR ON, TMI aucun) ; Q-H ouverte (valorisation
  terminale nette vs brute, défaut nette) ; OPT-4/3/15 recalculés,
  OPT-16/18 nouveaux ; biais résiduel nommé (R-15 §12, spreading v2).
- 1.5 Fix D-1 + mineurs → cheap-design (RESUME ses_dc3d22439ffenem7I8wFa5pmtz)
  — rev 5, 468 lignes. DONE : D-1 fixé (priceFactor(E+1), levier
  (1+g)/(1+r), échos §3.1/O4/O18/H54/Q-H/OPT-18/§9.3/R-15/§3.6) ; Q-H
  close (défaut (i) netLiquidation, réversible, §8.1) ; D-2..D-14
  appliqués ; §11 : alternative « horizon plan étendu » rejetée v1.
  Vérifié par l'orchestrator (greps ciblés). DESIGN GATE FINAL PASSÉ
  (rev 5) — la revue delta autorisait le démarrage après ce fix.
- 2-bis. Revue delta rev 4 (instance fraîche ses_dc3c38f68ffe2U1pWRWoxa2i90,
  read-only) : verdict MAJOR FINDINGS —
  D-1 (MAJOR) : liquidation pricée à priceFactor(E) au lieu de
  priceFactor(E+1) ⇒ levier (1+g)/(1+r) absent ⇒ métrique toujours
  anti-détention (contredit §3.1/§3.6 rev 4) ; fix une ligne spécifié.
  + 13 mineurs D-2..D-14 (fixtures g=0 rendent OPT-18 vacuant, règle CSG
  row §9.3 périmée vs [start,E+2], base S_y compte les lots acquis en y,
  périmètre palier per-type non dit, U et C_r non définis, OPT-15(b)
  faux, convention liquidation ni paramètre ni constante déclarée,
  DV-7 requis pour extension liste R12, hypothèse frozen-rules de la
  liquidation non nommée, gate timing pas scoper post-liquidation,
  monotonie fausse à g=0, wording O7/O18). Q-H : après fix D-1, défaut
  (i) net à prix E+1 cohérent U1/U2 — menu 3 options à directions nommées.
  IMPLÉMENTATION BLOQUÉE jusqu'au fix D-1. [bloquage levé par 1.5]
- 3. Revue DEEP (demande user U5, ses_dc3950e55ffeTpVc0VfHVVd3eV, read-only)
  sur rev 5 : verdict MAJOR FINDINGS — 3 majeurs + 6 mineurs.
  F-1 : optimum probablement IDENTIQUE sur les 3 profils (défauts g=0,
  CEHR ON) ; différences possibles = artefacts de recherche (acceptation
  r-dépendante) ; O9 non prouvé ; fix = re-scoring croisé des plans finaux
  (0 appel simulatePlan en plus) + écran dit l'égalité + oracle divergence
  (g entre deux yields) + O9 adouci.
  F-2 : grille de pas (p·target, €) vs palier (m·S_y, parts) incompatibles
  — stock > 6·target ⇒ palier inatteignable ; RW-1 : pas 0.25/0.5 donnent
  375/750 vs cap 500 ; fix = pas « palier » vendant ⌊m·S_y⌋ + check vague S.
  F-3 : formule palier auto-contradictoire (numérateur compte les ventes y,
  base exclut les lots acquis en y ; D-4/R-20/OPT-4 à réécrire).
  Mineurs F-4..F-9 (OPT-3 tautologique, OPT-13 sans palier null, OPT-18e
  ratio pré-impôt non engine, CEHR liquidation compté dans W vs garde-fou
  [start,E], F1(b) moot, « over-cap » vrai seulement si target=legal).
  Attaques refusées (vérifiées correctes) : cohérence discount tax/cash,
  équité horizon post-D-1, pas de cycle de la descente, borne 728.
- 1.6 Fix deep F-1..F-9 → cheap-design (RESUME ses_dc3d22439ffenem7I8wFa5pmtz)
  — rev 6, 487 lignes. DONE : F-1 (§5.5 re-scoring croisé du pool ≤ 9
  vecteurs, 0 simulatePlan en plus ; O9/§3.7 adoucis « MAY » ; §1 dit
  l'attente d'accord des colonnes ; §9.3 ligne plan identique ; OPT-19
  spécifié, fixture à trouver en vague S) ; F-2 (pas PALIER ⌊m·S_y⌋
  H56 ; R-21 frontière 6·target, « inerte, pas infaisable » ; budget
  recalculé 768/seed, |S|=9, 9003 worst case) ; F-3 (lots acquis en y
  exclus de la base ET du numérateur ; D-4/R-20/OPT-4/H57 alignés) ;
  F-4..F-9 appliqués (OPT-3 relabel, OPT-8(b), OPT-13 palier null,
  OPT-18(e) test d'ordre engine, CEHR liquidation §3.3/§9.3/R-15, F1
  simplifié, over-cap H50/§9.3). Caveats : fixture divergence OPT-19 →
  vague S ; RW-1 acquisitionYear assumé → vague S ; le re-scoring corrige
  le rapport, pas les chemins internes (dit §5.5).
- 4. Fix mécaniques de commit M-1/M-4/M-5/M-6 → cheap-mech
  (ses_dc3763133ffeW4ItGxjcFri4xd) — DONE : §5.5 remis sous §5 (duplicata
  « ## 6. » supprimé), clause OPT-6/7/8 dupliquée supprimée, OPT-19 ajouté
  à la liste O2 (défaut vague S nommé), label §13 « after rev 6 » ;
  doc 487 → 485 lignes ; greps de vérification passés ; zéro déviation.

## Decision log

- (session start 2026-12-01: Runway CLOSED — commits W1 4d6447d, W2 ee8d064,
  IMP-5 ffd953e, mapper b351bcb, W3 9a4d35f, clôture+W3b c82afa4 ;
  620 tests / 49 fichiers ; « strip en tête » abandonné — non reconnu par
  l'utilisateur ; échec partiel ≠ FATAL documenté §7.2 ; l'affichage des
  erreurs par stratégie est reporté au design optimizer. Revue sémantique
  de closure §6 non passée : passerelle de revue en panne (4 échecs) ;
  la vague avait r1+r2 SOUND COMMITTABLE (rouge/vert F2 par mutation).)
- U1 (2026-12-03, user, hiérarchie objectifs optimizer) : PAS de hiérarchie
  fixe — si hausser la TMI / payer la CEHR donne plus de cash à placer ET que
  le placement couvre le surcoût (sortie des actions de l'entreprise), c'est
  à prendre en compte. Les garde-fous deviennent des choix CGP : « éviter
  CEHR : oui/non », « plafond TMI : non / montant » (paramètres D15, pas une
  contrainte muette). La métrique continue d'évaluer couverture du surcoût
  par le placement (composition nette).
- U2 (2026-12-03, user, plancher + forme du plan) : pas de plancher de
  conversion dur ; « à l'horizon » n'est pas compris — UI en français plain
  (ex. « sur les N prochaines années »). Objectif réel : augmenter les gains
  en RÉDUISANT le risque de dépendance à l'action (salaire + cours corrélés)
  → ventes régulières PAR PALIERS autant que possible, « comme un DCA
  inversé ». La régularité (paliers) devient un principe de forme du plan,
  pas un plancher terminal.
- U3 (2026-12-03, user, palier + prix) : (a) un palier plat %/an du total
  est TROP rigide — le dossier peut avoir plusieurs années d'accumulé,
  des années inégales ; (b) la composante PRIX compte : +/- 20-40 % entre
  deux fenêtres de ventes ; si le marché casse (hors raison entreprise),
  mieux vaut NE PAS vendre et attendre la reprise — mais « à un moment il
  faut quand même vendre ». Amendement design requis (rev 4) : sémantique
  du palier (glissant sur le vendable de l'année ?), éventuel conditionne-
  ment prix, pression de conversion à terme. Défauts garde-fous fixés :
  éviter CEHR = OUI ; plafond TMI = AUCUN (Q-A/Q-B closes).
- U4 (2026-12-03, user) : implémentation lancée après l'amendement U3
  (vagues S → O0 → O1 → O2 → O3 → O4 ; contrat rigoureux).
- U5 + DEEP-GATE (2026-12-03, user) : « commit le design, MAIS avant de te
  lancer, fait faire une revue par deep (opus), je suis sûr qu'il va te
  trouver des trucs qui vont pas » → consult deep (read-only) sur rev 5
  AVANT le commit du design (autorisé par U5, un commit) et AVANT la
  vague S. Findings majeurs → fix round producer avant commit.
- Revue design r1 (2026-12-03, cheap-design-review ses_dc3ef92b6ffeFAGc5HoP9i3R6T)
  : verdict MAJOR FINDINGS — R-1 métrique vs mandat, R-2 plancher pré-empte
  l'arbitrage, R-3 dates candidats non clampées à l'année session (throw
  validate.ts:99-106), R-4 ensemble de lignes de W_r non épinglé (comparaison
  OPT-3 biaisée), R-5 budget 1500 < besoin 2722 (2e seed starvée) ;
  + 14 mineurs R-6..R-19. Fix round lancé (attempt 1.2) avec U1/U2.

## Blockers

None.
