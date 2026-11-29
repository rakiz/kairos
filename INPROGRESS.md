# INPROGRESS

<!-- Orchestrator-owned in full: sub-agents NEVER edit this file — they return
     progress updates (steps done, blockers) in their factual return, and the
     orchestrator transcribes them. On resume, reconcile every note against
     git before trusting it (committed work is invisible to `git status`) —
     full contract: dev-workflow skill (§1). Holds exactly ONE task. -->

## Current task

**Wave 4 — FX frankfurter/ECB** (TODO.md Phase 2 : « FX rates via
frankfurter.app … permanent cache, manual-entry fallback, `fxRateBasis`
config (D11) »). Choix utilisateur (2026-11-29) : FX avant l'import CSV
générique. Débloque les lots USD dans les totaux (Diagnostic) et Phase 3.

## Budget

budget: cap=$<X> | per-child=$<Y> | max-children=<Z>
spent: $0 (from the usage ledger; orchestrator-updated)

## Steps

- [x] Design : contrat de la couche FX — docs/design-fx-rates.md **rev 6**
  close (trail §15 ; revues r1/r2 cheap + r1/r2 strong + fix chirurgical
  + amendment rev 6 arbitré par l'utilisateur ; sémantique cœur validée ;
  A1a/A2/A3 vérifiés contre la méthodologie frankfurter — decision log).
- [x] Livrable 1 — cœur FX (tâches 0–8 du doc) : setup.ts (stub fetch throw
  + reset localStorage), src/fx/* + hooks + companions + tests, édit SPEC O1
  + PRODUCT 6b AVANT le premier fetch( ; zéro réseau dans Vitest.
  429 tests verts, tsc ✓, build ✓.
- [x] Revues livrable 1 : r1 CHANGES-REQUIRED → fix → r2 CHANGES-REQUIRED
  (m-D major, claim producteur falsifié) → rung terminal conform + revue
  terminale → arbitrage utilisateur (b) : doc amendé rev 6, code inchangé.
- [ ] Revue sémantique de commit D1 (cheap-review fresh, §6) puis proposition
  de commit (cadence choisie : 1 commit/livrable).
- [ ] Livrable 2 — câblage et libellés (tâches 9–17 du doc rev 6) : App owner
  du store, convert.ts, Diagnostic/LotForm/ContextForm convertis, captions,
  eurLots retiré, nonSimulableLots conservé, oracles rendus §8.9/8.10.
  Palier cheap-code (brief contre l'API réelle rev 6).
- [ ] Revue livrable 2 (cheap-review, fresh) + fix éventuel.
- [ ] Clôture (orchestrateur) : TODO.md:46 tické ATOMIQUEMENT avec la nouvelle
  ligne livrable 3 (texte §13 du doc), CHANGELOG, DESIGNS, commit de clôture.

## Delegations

- wave 4 | lane rigorous | budget 18 dispatches ; consommé 21 (cause notée à l'utilisateur : 4 rounds design + 2 retours vides re-routés + 1 claim de fermeture falsifié)
- 1 | design couche FX (step 1) | cheap-design | écrit docs/design-fx-rates.md ; lit CONVENTIONS/RULES/SPEC + fichiers src cités au brief | brief orchestrateur : D11 + sondes API live inlined | task_id=ses_dd77d2436ffe2sERNjDuXxv4ac | completed | retour inline | digest: attempt 1 echo ✓, rev 1 ; décisions 1–7 tranchées ; contradictions §9 (domain.ts vs assemble.ts USD brut) ; open questions O1–O5
- 2 | revue design r1 (gate architectural) | cheap-design-review (fresh) | lecture doc + fichiers cités ; aucun écrit | doc rev 1 + décisions figées O1–O5 | task_id=ses_dd777308dffeoVlh1MLP7H1QnF | completed | retour inline | digest: GO-with-fixes ; probes re-exécutées ✓ ; B1 gate non appliqué (LotForm.tsx:164, ContextForm.tsx:128) ; B2 gate non-EUR EXISTE (assemble.ts:288-290) ; B3 champs manqués (purchasePricePerShare, offeringStartFmv, performanceBudgetConsumed) ; W1–W12
- 1.2 (corrige 1) | fix doc design | cheap-design (resume) | doc seul | findings B+W inliné | task_id=ses_dd77d2436ffe2sERNjDuXxv4ac | completed | retour inline | digest: attempt 1.2 echo ✓, rev 2 ; B1–B3+W1–W12 corrigés ; rejet documenté W10 (UX_PRINCIPLES #31 inexistante)
- 3 | re-revue design r2 (fresh) | cheap-design-review (fresh) | doc rev 2 + fichiers cités | findings r1 + claims | task_id=ses_dd771e8c9ffeVoif3dy3ndw6t0 | completed | retour inline | digest: NO-GO ; 15/15 r1 clos ; delta → D1–D3 bloquants (alias write-once épingle today ; useFxRates sans point d'appel ; câblage aperçu manquant + io→fx) + D4–D7
- 4 | fix doc design rev 3 | strong-design | doc seul | doc rev 2 + findings D1–D7 + O1–O5 | task_id=ses_dd76fbe8dffe9kUYkQBB7y5a1D | completed | retour inline | digest: attempt 2 echo ✓, rev 3 ; projections séparées du cache immuable ; câblage App/Diagnostic défini ; frontière io↔fx ; pending ; table manual ; RULE-DEVIATION §14
- 5 | revue design r3 (strong, fresh) | strong-design-review (fresh) | doc rev 3 + fichiers cités | doc + findings r1/r2 + contrat | task_id=ses_dd765185effenP6F7tZwITqtaV | completed | retour inline | digest: NO-GO ; cœur sain ; N1 (preview→committedLots=[] inerte), N2 (tests réseau sans stub), N3 (snapshot mute pas en cache hit → D1 inerte) ; M1–M3 ; 4 W
- 6 | fix doc design rev 4 | strong-design (resume) | doc seul | findings N/M/W inliné | task_id=ses_dd76fbe8dffe9kUYkQBB7y5a1D | completed | retour inline | digest: attempt 2.2 echo ✓, rev 4 ; N1 descopé livrable 3 ; N2 stub fetch (tâche 0) ; N3 blob chargé avant 1er snapshot ; M1 projection session-only ; M2 abort timeout-seul ; M3 zéro props FX + tests verts ; W-a..W-f (oracles figés)
- 7 | re-revue design r4 (strong, fresh, delta) | strong-design-review (fresh) | doc rev 4 + fichiers cités | rev 4 + findings + claims | task_id=ses_dd7599f8bffemvf7D3JFVCjBYU | completed | retour inline | digest: NO-GO FINAL ; r1/r2 clos ; sémantique cœur validée ; F1 (oracles = chaînes rendues 0 déc.), F2 (lastAttemptAt), F3 (livrable 3 = lignes parsées + TODO tracé) ; 5 mineures ; demande arbitrage humain
- 8 | fix chirurgical rev 5 | strong-design-alternative (fresh) | doc seul | findings F+m inliné + doc rev 4 | task_id=ses_dd73ba4e2ffenbrdRrodHe5DTQ | completed | retour inline | digest: attempt 1 echo ✓, rev 5 ; F1/F2/F3 tranchés ; m1–m5 appliqués ; §15 Review trail ; git vérifié doc seul
- 9 | impl D1 complète | strong-code | src/test/setup.ts + src/fx/* + hooks + companions + tests ; SPEC/PRODUCT 6b ; RIEN d'autre | doc rev 5 + A1a/A2/A3 vérifiés | task_id=ses_dd7370960ffef1AcMUZ3cPvT71 | ÉCHEC vide | retour inline | digest: RETOUR VIDE + ZÉRO WRITE (worktree vérifié) ; cause : contexte épuisé en lecture (doc 590 l. + fichiers imposés) ; salvage : structure 8 fichiers + 4 décisions ; signature §7 : brief front-chargé
- 9.1 | resume-for-facts (unique) | strong-code (resume) | aucun écrit | — | task_id=ses_dd7370960ffef1AcMUZ3cPvT71 | completed | retour inline | digest: faits ci-dessus ✓
- 9.2a | impl D1 partie A (tâches 0,1,6b,2,3) | cheap-code (re-routage §7-i, brief resserré) | setup.ts, src/fx/{types,source,pairs,parse}.ts + .md + tests ; SPEC/PRODUCT ; RIEN d'autre | lecture bornée §4.1,§4.2,§8.1-8.2,§13,§14 + salvage + faits A | task_id=ses_dd732f616ffeox473tt3YSeaIK | completed | retour inline | digest: 386 verts (32 fichiers), tsc ✓, build ✓ ; setup.ts stub+reset ; SPEC:67-73+D11 v2/providers/ecb/#23 ; PRODUCT:28,64 ; source.md porte revue A1a/A2/A3+sondes
- 9.2b | impl D1 partie B (tâches 4-7) | cheap-code (fresh) | src/fx/{cache,resolve,store}.ts + hooks + .md + tests ; RIEN d'autre | lecture bornée §4.2,§4.3,§5,§8.3-8.5,§8.7,§13,§14 + code partie A + salvage | task_id=ses_dd7318397ffe1jl9ScfKpmsw47 | ÉCHEC vide | retour inline | digest: RETOUR VIDE + ZÉRO WRITE (worktree vérifié) ; resume-for-facts : conception complète non écrite + salvage 7 décisions ; cause : sur-lecture de spec
- 9.2c | impl D1 partie B (escalade, salvage settled) | strong-code-alternative | src/fx/{cache,resolve,store}.ts + src/hooks/useFxRates.ts + .md + tests ; RIEN d'autre | salvage 9.2b inliné + lecture bornée | task_id=ses_dd72ed0d7ffe3CSLp0FkkJYfXr | completed | retour inline | digest: attempt 9.2c echo ✓ ; 419 verts, tsc ✓, build ✓ ; cache/resolve/store/hooks + 3 tests + 4 companions ; RULE-DEVIATION :156 ; écarts déclarés (FxCore, setTimeout chaîné, W3 faible, M1 structurel, alias≠rate lecture)
- 10 | revue code D1 r1 | cheap-review (fresh) | diff worktree + contrat ; un run /tmp ; aucun écrit | artefact D1 + contract rev 5 + écarts | task_id=ses_dd7291025ffe5A2AWiDFqyZ31r | completed | retour inline | digest: CHANGES-REQUIRED ; 419 ✓ ; MAJOR test surface réseau absent ; minors : oracles §8.5/§8.7 manquants, alias≠rate lecture + justification fausse, formes publiques ≠ §4.1 non déclarées, SPEC:70 omet expand, expand session, types.ts organisation ; écarts #1-#4 acceptés (M1 vérifié structurel)
- 10.1 | fix round D1 | strong-code-alternative (resume) | resolve/store/types + tests + .md + SPEC:70 ; RIEN d'autre | findings r1 inliné | task_id=ses_dd72ed0d7ffe3CSLp0FkkJYfXr | completed | retour inline | digest: attempt 9.2c.1 echo ✓ ; M-A test D7 + mutant ; m-A 4 oracles ; m-B timer/D2 ; m-C lecture conflict ; m-D claim « conforme » (à vérifier) ; m-E SPEC:70 ; m-F sessionProjections + mutant ; m-G types.md ; 429 verts
- 11 | re-revue D1 r2 (fresh, delta) | cheap-review (fresh) | delta + un run ; aucun écrit | contract + findings r1 + claims | task_id=ses_dd722694dffe9aZOY0lHg2o6Qy | completed | retour inline | digest: CHANGES-REQUIRED ; 429 ✓ ; M-A/m-A/m-B/m-C/m-E/m-F clos (mutants vérifiés) ; m-D MAJOR NON CLOS — producteur avait tort : 3 divergences §4.1 (state/reason vs status/error ; readonly string[] vs Record) ; nouveau mineur : visibilitychange positif jamais asserté ; demande conform OU amend doc
- 12 | conform D1 §4.1 (m-D + mineur) | strong-code-alternative2 (rung terminal) | store/types + tests + types.md ; RIEN d'autre | fix énuméré inliné | task_id=ses_dd71f90baffeY7BQYitkO7BtzC | completed | retour inline | digest: attempt 10 echo ✓ ; FxLookup state/reason, accessor refreshFailed, maps readonly string[], visibilitychange = 2 GETs exact ; mutants copie/restaure ; 429 verts, tsc ✓, build ✓
- 13 | re-revue D1 terminale (fresh) | strong-review-alternative2 (fresh) | delta + un run ; aucun écrit | §4.1 + fix + claims | task_id=ses_dd71e4c3dffebn88gXiJ29TadD | completed | retour inline | digest: CHANGES-REQUIRED ; 429 ✓ + tsc ✓ ; items 1-5,7 clos ; item 6 (types.md:14) toujours faux ; 2 majors cluster : FxStore sans méthode lookup (doc:148,375), clearQuarantine 2-args, timeoutMs en policy ; demande décision humaine (conformer code OU amender doc)
- 14 | amendment doc rev 6 (arbitrage utilisateur (b)) | cheap-mech | doc + types.md + 1 ligne test ; RIEN d'autre | divergences tranchées inliné | task_id=ses_dd716e16effe0w30n5rkXvHb16 | completed | retour inline | digest: §4.1 rev 6 (lookupFxRate libre, clearQuarantine 2 args, timeoutMs policy) ; doc:257,377 alignés ; §15 rev 6 ; types.md:14-17 honnête ; test :99 toMatchObject offline ; 429 verts ; 3 refs résiduelles signalées
- 14.2 | aligne refs résiduelles | cheap-mech (resume) | doc 3 lignes | — | task_id=ses_dd716e16effe0w30n5rkXvHb16 | completed | retour inline | digest: doc:410,:539,:588 alignés ; 429 verts ; aucun autre changement

## Decision log

- deep-gate: class=architectural-fx-contract | scope=couche FX frankfurter/ECB (fetch GET-only, cache permanent localStorage, fallback manuel, intégration totaux Diagnostic) | instances=[] (n=0) | library=miss | GT=no | C=$0 | Δ=$0 | verdict=SKIP (design routé cheap-design + revue indépendante cheap-design-review ; aucun consult deep prévu)
- deep-gate: class=design-ladder-escalation-wave4 | scope=fix rev 3 du doc FX après NO-GO round 2 (D1–D3 bloquants acquis) | instances=[] (n=0) | library=miss | GT=yes | C=$0 | Δ=$1 (strong-design + strong-design-review) | verdict=CONSULT (Review bound épuisé au palier cheap : round1→fix→round2 NO-GO, pas de 3e round ; majors acquises non contestées → palier suivant obligatoire)
- deep-gate: class=impl-ladder-escalation-d1 | scope=conformité m-D (3 renames §4.1) + assertion visibilitychange, fix énuméré mécanique | instances=[] (n=0) | library=miss | GT=yes | C=$0 | Δ=$2 (strong-code-alternative2 + sa revue) | verdict=CONSULT (Review bound épuisé : round1→fix→round2 CHANGES-REQUIRED, major acquise non contestable — preuve doc:114-117 vs store.ts:39-42)
- Decisions figées (2026-11-29, batch utilisateur O1–O4 + O5 orchestrateur) : O1=amender SPEC vers api.frankfurter.dev/v2 + providers/ecb ; O2=fetch GET accepté (notice : devise+dates dérivées, pas d'identité ; chemin manuel conservé) ; O3=(b) cours actuels au taux du jour libellé « taux du jour », priceDate différé ; O4=formulaire taux manuel différé ; O5=monthlyAvg différé jusqu'à validation H11. C3 (design-etrade-import.md:209) : tranché à la première tâche simulation Phase 3.
- A1a/A2/A3 vérifiés (orchestrateur, 2026-11-29, source : frankfurter.dev/methodology/ — « Frankfurter never edits or deletes raw provider observations » ; les révisions historiques ne touchent que le blend, « Scoping with providers bypasses them » ; recommandation audit = « query a single official provider » + stocker taux/date = le design ; publication ECB ~16 h CET ✓). Le prérequis du cache permanent tient pour la route provider.
- Arbitrage utilisateur D1 (2026-11-29) : divergences API doc↔code tranchées (b) — le doc s'aligne sur le code (rev 6), le code ne change pas ; préoccupation utilisateur portait sur la fonctionnalité : confirmée inchangée (429 tests, 4 passes de revue sur la cascade/cache/store) ; cadence commits = 1 commit/livrable.
- Wave 3 close (2026-11-29) : commit aaff517 (slices 1–2) + commit de clôture (slice 3 + docs) ; arbitrages archivés dans DESIGNS.md (arb-B5/B6/B7, arb-9.1a, arb-9.2a, arb-9.5). Restes : QA visuelle vue d'import (Phase 4) ; §8 open items (a)–(d), dont (c) formule capitalGains (owner moteur).

## Blockers

None.
