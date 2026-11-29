# SPEC

<!-- Stable specifications: what the project IS and must do. Changes only
     through an explicit decision. Keep each section short. Re-read rule:
     dev-workflow skill (§5). -->

## Overview

A 100% client-side (Local-First, GitHub Pages) pedagogical simulator for RSU and
ESPP equity compensation under the French 2026 tax framework, built for a CGP
(wealth-management advisor) to use in client meetings. It visualizes
concentration risk, vested/unvested lot accumulation, the time cost of holding,
and the effect of the annual 300,000 EUR qualified-acquisition-gain cap.
Strictly pedagogical: no personalized financial or tax advice — a permanent
disclaimer states the CGP alone provides advice. No backend; the only outbound
request is the FX-rate GET, carrying the currency pair and a date derived from
the lots or the session day and no other client data; manual entry is the
offline fallback; optional local .json save/load and print/PDF export.

## Goals

- Lot management: add/edit/delete RSU and ESPP lots (vested/unvested), 1-click
  demo dataset ("Cas type Tech"), tolerant generic CSV import, dedicated
  E*TRADE export import (D12), local .json export/import.
- Module 1 — Concentration diagnostic: RSU weight (vested, then vested+unvested)
  vs total wealth, unvested pipeline visualization, accumulation-risk alert vs
  the 300 kEUR/yr cap, price stress tests (-20 %, -35 %, -50 %, +30 %).
- Module 2 — Fiscal runway: year-by-year lot drawdown simulation targeting an
  annual acquisition-gain cap (default 300 kEUR, adjustable); years to
  liquidate, excess remainder, per-year tax / net proceeds.
- Module 3 — Pedagogy: "sell at a bad time & reinvest" vs "wait for a good
  price" comparator; computes the rebound rate required for option B to catch
  up with option A (three reinvestment profiles — secure / medium / risky,
  defaults 3 % / 5 % / 7 %, user-editable, D13).
- Module 4 — Scenario comparator (Statu quo / fiscal smoothing <=300 kEUR/yr /
  accelerated de-concentration) + "Export PDF" of the COMPLETE sale plan via
  @media print (browser Save-as-PDF; no PDF library): context, lots,
  diagnostic, year-by-year sale plan, scenario comparison, charts, pedagogical
  explanations, non-advice banner — attachable to a prospecting email (D14).
- ESPP support: purchase-date discount treated as salary advantage taxed at
  purchase (does NOT consume the 300 kEUR RSU cap); sale taxed on the
  market-value-at-purchase basis (PFU 31.4 % or progressive-scale option).

## Non-goals

- No personalized financial/tax advice: permanent pedagogical disclaimer;
  the CGP alone owns the recommendation.
- No backend, no database, no API keys. The only outbound request is the
  FX-rate GET, carrying the currency pair and a date derived from the lots or
  the session day; no other client data is transmitted. Manual entry is the
  offline fallback.
- Not a tax return preparer; simplified household-scale simulation only.

## Constraints

- TypeScript + React (Vite) + Tailwind CSS + sober UI + Recharts.
- Vitest unit tests for the tax engine, the lot parser and the
  projection/staggering algorithms.
- GitHub Pages: `base` in vite.config.ts for /<repo>/ (custom domain safe),
  no absolute URL routes (tab/state navigation or hash routing),
  .github/workflows/deploy.yml build+deploy workflow.
- All French 2026 tax parameters externalized in src/config/tax-rules-2026.json
  (never hardcoded in UI components; extensible to 2027.json, etc.):
  18.6 % social levies on eligible gains (PFU 31.4 % = 12.8 % IR + 18.6 % PS,
  progressive-scale option); qualified plan: acquisition gain vs sale
  capital-gain split, non-carry-forward annual 300 kEUR cap with 50 %
  allowance below / salarial regime above (CSG/CRDS 9.7 % + 10 % contribution,
  parameterized); non-qualified plan: gain taxed as salary at vesting;
  CEHR (3 %/4 % beyond 250 kEUR single / 500 kEUR couple); household income tax
  computed by simulating the full progressive scale (tranches x householdParts
  in the JSON) — TMI is an OUTPUT, never an input.
- Data model v1 is multi-currency and multi-holder: `currency` + FX rates from
  api.frankfurter.dev/v2, provider route `providers/ecb` (ECB reference rates — free,
  open-source, NO API key, CORS, history since 1999 (1999-01-04); GET-only). The
  only outbound request is one GET per missing pair, `https://api.frankfurter.dev/v2/providers/ecb/rate/{currency}/eur?date=YYYY-MM-DD` (optionally `&expand=providers` on a revalidation),
  carrying only the provider path, the ISO currency code, the ISO date and the optional public `expand` flag (the currency pair and a date derived from the lots or the session day); no amount,
  identifier, holder or context; `credentials: "omit"`, `referrerPolicy: "no-referrer"`,
  `cache: "no-store"`, no headers, no body (ANTI_PATTERNS #23 deviation, FX design §14; accepted O2 2026-11-29).
  Historical rates are immutable → permanently cached (localStorage + .json
  save); manual entry is the offline fallback; non-business days resolve to the
  last published rate. `fxRateBasis` config key selects the fiscal convention
  (spot at date vs monthly/yearly average) [BOFiP to validate].

## Design decisions (2026-11-28, from deep review — BOFiP validation pending where noted)

- D1 (M1): Qualified plan — tax due the year of CESSION, cap consumed by the
  sale year's acquisition gain. Non-qualified — taxed at vesting, never
  consumes the cap. ESPP discount — taxed at purchase, never consumes the cap.
  Engine reasons per taxYear. [BOFiP to validate]
- D2 (M2): `lossTreatment` config key with two strategies, exactly one
  applied per lot: `realizedCap` (default) — acquisition gain capped at
  actually realized price (min(vestValue, salePrice)) and NO separate capital
  loss on that lot (the loss is realized through the reduced base);
  `vestBasis` — acquisition gain fixed at vestValue and the shortfall becomes
  a net sale capital loss imputable on the year's other capital gains
  (carry-forward per H8). Never both. [BOFiP to validate]
- D3 (M3): Two distinct parameters — `legalThreshold` in tax config (not
  editable in the main UI; overridable ONLY via the Advanced-parameters panel
  with an explicit warning, a derived `thresholdOverridden` flag and a listing
  on the printed sheet) and `targetAnnualAcquisitionGain` in the UI (default
  300 kEUR). The engine always applies the resolved threshold; the planner
  targets the user objective.
- D4 (M4): The progressive-scale option (vs PFU) applies ONLY to the
  PFU-eligible cession gains (D19 exceptions: ≤3× performance, no-risk + >2 yr
  holding, gains without function counterpart, legacy pre-2025 sales) —
  household-level, per-tax-year (`capitalGainsOptionByYear`), default PFU,
  CSG-deductible 6.8 % under the option. The salary-category part (D19
  default) is barème by nature: no option, no systematic double computation.
- D5 (M5): Income tax = simulated full household scale (D6 context); TMI is a
  displayed output. `filingStatus: single | couple` added for CEHR.
- D6 (M6): Module 3 rebound rate — measured from the shocked price, displayed
  both total and annualized. Option A reinvests NET of placement taxation;
  Option B exits NET of its exit tax. Bisection solver; closed-form PFU case
  `P* = ((V_A + K)/n − τV)/(1 − τ)` as reference unit test.
- D7 (M7): v1 data model multi-currency (manual FX at date) + multi-holder —
  see Constraints.
- D8 (M8): Module 2 `lotOrdering` strategy in scenario config (FIFO default,
  optional "low acquisition gain first"), lots are fractionable, strategy
  DISPLAYED with a "pedagogical heuristic, not optimal" notice. Non-qualified
  and ESPP lots follow a separate declared sale policy.
- D9 (M9): `rulesForYear(y)` returns the year's ruleset if present, else the
  latest known set with a `frozenAssumption` flag — shown on screen and on the
  printable sheet.
- D10 (M10): ESPP — `discountTaxedViaPayroll: boolean` (default true; false →
  alert + discount taxed in-simulation), optional `offeringStartFmv` (lookback),
  and `EsppPlan { contributionPct, periodMonths, discountPct, lookback }` to
  project recurring accumulation into concentration/pipeline.
- D11: FX source = api.frankfurter.dev/v2, provider route `providers/ecb` (ECB, no API key, GET-only, cached
  permanently since historical rates are immutable; manual offline fallback;
  last published rate for non-business days); `fxRateBasis` selects the fiscal
  convention [BOFiP to validate]. Tax-rules updates stay human-validated in
  the repo (v1: bundled JSON; v2: optional GET of a published ruleset).
- D12: E*TRADE import — E*TRADE does NOT offer CSV on these views: the export
  is XLSX-only, parsed by a NATIVE reader (no SheetJS; ZIP central directory +
  DecompressionStream('deflate-raw') + DOMParser, DOCTYPE/ENTITY rejected).
  Primary sources: `G&L_Expanded` (sales: vest date/FMV per sold lot, ordinary
  income recognized, proceeds, Grant Number), `HoldingByStatus_expanded`
  (tranche-level vest schedule, blocked/blackout with release dates, next
  vest, per-tranche tax withholding), `BenefitHistory` (ESPP discount +
  offering-start FMV + events). Collapsed variants are cross-checks only.
  One variant per view family (expanded wins, others dropped with a stated
  reason); dedup by (grant, dates, qty, price) with a conflict report. A
  canonical account-level current price is derived ONCE from the selected
  snapshot. Mapping by header NAMES within (sheet, record-type) scope — never
  by column letter; cells placed by their `r` attribute (gaps = null).
  Field provenance per lot: imported / derived / manual-required — the
  remaining gaps (isQualified, vest FMV of vested-unsold tranches without a
  same-date sale, vesting beyond next-vest) are completed by HAND in a
  preview, never invented. The generic CSV import stays for other brokers
  (English/French headers tolerated there only).
- D13: Reinvestment yield profiles on `ClientContext`:
  `{ securePct, mediumPct, riskyPct }` — defaults 3 % / 5 % / 7 % held in the
  config JSON, all user-editable in the UI. The Module 3 comparator runs on
  these three profiles (replaces the earlier safe/diversified pair).
- D14: "Export PDF" = the complete plan sheet rendered for @media print
  (browser Save-as-PDF produces the attachable file; NO PDF library
  dependency). The sheet carries: client context, lots table, concentration
  diagnostic, year-by-year sale plan (Module 2), scenario comparison
  (Module 4), print-safe SVG charts, pedagogical explanations, frozen-rules
  flag, non-advice banner, simulation date and rules filename.
- D15: EVERY number is a parameter, never a constant. (a) All rates,
  thresholds, scale brackets, CEHR settings, yield profiles and stress-test
  magnitudes live in the versioned tax-rules JSON — a law evolution is a JSON
  edit (structure changes bump `schemaVersion` major; value-only changes do
  not touch it). (b) Engine functions are pure
  and receive the full rules object as an argument; zero module-level rate
  constants. (c) The UI exposes an "Advanced parameters" panel where the CGP
  overrides any value at runtime (what-if pedagogy, or law change before the
  app is updated): per-parameter "modified" badge + reset-to-default. (d)
  Overrides persist in the saved .json and are listed on the printable sheet
  (defensibility in meetings).
- D16: Vesting income and the ESPP discount are computed on the REMAINING
  shares (`shares − soldShares`) — `soldShares` means shares sold BEFORE the
  simulation horizon (already taxed in prior years); sales inside the horizon
  never touch pre-sold shares.
- D19 (source: professional guide 2026, [BOFiP] to validate): the CESSION
  gain of RSU/ESPP is NOT a flat PFU-vs-barème choice. For gains acquired in
  exchange for employee functions: SALARY category by default (progressive
  scale + CEHR + 10 % employee contribution); EXCEPTION — the fraction of the
  gain ≤ 3× the "performance financière" (parameterized) stays on PFU
  (config rates); EXCEPTION — no-risk-of-loss + holding > 2 years: PFU.
  Gains without function counterpart: PFU. This regime layers on top of D4
  (the per-year household option remains, now constrained); the engine and
  Modules 2/3/4 must route the cession gain through it; the 3×-performance
  test needs a `financialPerformance` parameter per LOT (default = the lot's
  acquisition gain, H20 — legal definition unverified).
- D20: Sources — the app displays (pedagogy callouts + printable-sheet
  footer) links to the origin of the reference guides:
  https://aurea-wm.fr/fiscalite/rsu/ and https://aurea-wm.fr/fiscalite/espp/
  The source guide itself is NEVER cited as a document nor bundled: knowledge
  only, links to the publisher's public pages.
- D17: Module 5 — Donation (dons de titres). Donating eligible lots (RSU or
  ESPP) to a qualifying organization (intérêt général / RUPA — configurable
  org profile): (a) tax CREDIT = rate × market value of donated shares
  (`donationCredit.rate` per org profile — 66 % standard, 75 % specific orgs,
  [BOFiP]; income-based ceiling parameterized); (b) latent capital gain is
  NOT taxed (a donation is not a sale — no PFU on the transferred gain);
  (c) the qualified ACQUISITION gain on donated shares is controlled by
  `acquisitionGainOnDonation: "due" | "waived"` (default per BOFiP check —
  the cession trigger does not obviously fire on a donation; doubtful, must
  stay visible) [BOFiP]; (d) the module shows, per selected lot block: tax
  avoided (capital gain + credit earned), tax still due, and a net comparison
  vs "sell then donate the cash" — same non-advice framing as everything else.
  All rates/ceilings in the tax-rules JSON (D15).
- Clean, modular, well-typed TypeScript, commented where the tax logic is
  subtle. Implementation order: full file tree first, then core files
  (tax-rules-2026.json, calculation engine, main components, Vite/GitHub
  Actions config).

## Out of scope

- Anything server-side (by design, see Non-goals).
- Tax-year VALUES other than 2026 (structure and frozen-rules projection ready
  for later years — see D9).
- Multi-jurisdiction vesting (gains split across countries worked during the
  vesting period, treaty allocation): professional-advice territory, flagged
  by the source guide itself — explicitly out of scope, an informational hint
  only if relevant dates are detected.
- Enveloppes/actifs non modélisés (ex. assurance-vie 17.2 %) — only referenced
  as a distinct rate compartment if modeled later.
- PER simulation and a named tax-product catalog (Girardin, LODEOM, Pinel…):
  explicitly DEFERRED by owner decision (2026-11-28) — the simulator stays
  RSU/ESPP-focused for now. When built, it will be as a product CATALOG with
  the non-advice guardrail reinforced (the CGP owns the recommendation), not
  as generic advice.

## Original mission brief (verbatim, FR)

> # Mission : Construire un simulateur pédagogique RSU / Actions Gratuites (Cadre Fiscal Français) pour un CGP
>
> Tu es un ingénieur logiciel senior spécialisé en applications web React/TypeScript et en modélisation financière/fiscale.
> Construis une application web statique (**100 % côté client / Local-First**, compatible **GitHub Pages**) destinée à un **Conseiller en Gestion de Patrimoine (CGP)** en rendez-vous client.
>
> ## Positionnement & Garde-fous obligatoires
> - **Outil pédagogique et d'aide à la visualisation** pour un CGP : il aide à objectiver le risque de concentration, l'accumulation des lots (`vested` + `unvested`), le coût d'opportunité temporel et l'effet du plafond annuel de **300 000 €** sur les gains d'acquisition qualifiés.
> - **Pas de conseil financier ou fiscal personnalisé** : afficher clairement et en permanence une mention pédagogique indiquant qu'il s'agit d'une simulation indicative ne constituant pas un conseil en investissement ou une consultation fiscale (le CGP assure seul le conseil et la préconisation).
> - **Confidentialité / Local-First** : aucun backend, aucune base de données, aucun envoi de données client sur un serveur externe. Tout tourne dans le navigateur (avec sauvegarde/chargement optionnel de fichiers `.json` locaux et export PDF/impression).
>
> ## Stack technique & Déploiement GitHub Pages
> - **Langage & Framework** : TypeScript + React (Vite) + Tailwind CSS + composants UI sobres + bibliothèque de graphiques (ex. Recharts).
> - **Tests unitaires** : Vitest pour tester le moteur fiscal, le parseur de lots et les algorithmes de projection/échelonnement.
> - **Configuration GitHub Pages** :
>   - Configurer `base` dans `vite.config.ts` pour supporter un déploiement sous `/<nom-du-repo>/` (et un domaine custom).
>   - Éviter les routes URL absolues sensibles au rechargement sur GitHub Pages (privilégier la navigation par onglets/états ou hash routing).
>   - Fournir un workflow `.github/workflows/deploy.yml` pour build (`npm run build`) et déployer sur GitHub Pages.
>
> ## Règles fiscales françaises externalisées (`src/config/tax-rules-2026.json`)
> Ne jamais coder les taux en dur dans les composants UI. Centraliser les paramètres dans `src/config/tax-rules-2026.json` (et structurer pour pouvoir ajouter `2027.json`, etc.) :
> - **Prélèvements sociaux sur les revenus mobiliers / plus-values éligibles (2026)** : **18,6 %** (et **PFU / Flat Tax à 31,4 %** : 12,8 % IR + 18,6 % PS, sauf option au barème progressif). Garder une distinction claire avec les compartiments non concernés par ce taux (ex. 17,2 % sur d'autres enveloppes/actifs si modélisés).
> - **Plan qualifié (AGA / RSU conformes au cadre français)** :
>   - Distinguer **gain d'acquisition** (valeur au *vesting*) et **plus-value de cession** (prix de cession - valeur au *vesting*).
>   - **Plafond annuel global et non reportable de 300 000 €** sur le gain d'acquisition qualifié :
>     - Fraction ≤ 300 000 € / an : abattement de **50 %** (ou paramètres configurables pour régimes spécifiques/abattements selon dates d'AGE, d'acquisition et de cession) + imposition au barème de l'IR + prélèvements sociaux (18,6 % dans le modèle 2026).
>     - Fraction > 300 000 € / an : bascule vers le régime des traitements et salaires (sans abattement de 50 %, CSG/CRDS revenus d'activité à 9,7 % + contribution salariale de 10 % selon paramètres).
>   - **Plus-value de cession** : PFU à **31,4 %** par défaut ou option au barème progressif.
> - **Plan non qualifié** :
>   - Gain d'acquisition traité comme rémunération/salaire au *vesting* (cotisations/imposition à l'acquisition), plus-value de cession calculée sur l'écart post-*vesting* (PFU 31,4 % ou barème).
> - **Seuils complémentaires modélisables** : CEHR (3 % / 4 % au-delà de 250 000 € célibataire / 500 000 € couple) et paramètre de taux marginal d'IR / simulation simplifiée du barème du foyer.
>
> ## Modèle de données (Lots `vested` & `unvested` + Patrimoine)
> Concevoir un modèle TypeScript clair pour :
> 1. **Lots de RSU (`RsuLot`)** :
>    - `id`, `label` / `grantCode`
>    - `status`: `"vested"` | `"unvested"`
>    - `isQualified`: boolean
>    - `grantDate`, `vestDate`, `plannedSaleYear` (optionnel)
>    - `shares`: number
>    - `vestPricePerShare`: number (prix d'acquisition / valeur au vesting)
>    - `currentPricePerShare`: number (cours actuel ou projeté)
> 2. **Contexte patrimonial & fiscal du client (`ClientContext`)** :
>    - `annualGrossIncome`: number (revenu hors RSU)
>    - `householdParts`: number (ex. 1, 1.5, 2)
>    - `otherInvestableAssets`: number (patrimoine financier hors RSU pour calculer la concentration)
>    - `expectedStockGrowthPct`: number (hypothèse d'évolution du cours de l'action)
>    - `safeYieldPct`: number (ex. 2,5 %–3 %)
>    - `diversifiedYieldPct`: number (ex. 6,5 %–7,5 %)
>
> ## Modules fonctionnels & Pédagogiques à implémenter
>
> 1. **Saisie & Import rapide** :
>    - Formulaire d'ajout/édition/suppression de lots (`vested` et `unvested`) + jeu de données de démonstration pré-chargé ("Cas type Tech / RSU") utilisable en 1 clic en rendez-vous.
>    - Import CSV simple et tolérant (mapping des colonnes) + export/import d'un fichier `.json` local.
>
> 2. **Module 1 — Concentration & Dépendance (Diagnostic)** :
>    - Calcul du poids des RSU (`vested` seul, puis `vested + unvested`) dans le patrimoine total (`RSU / (RSU + autres actifs)`).
>    - Visualisation du **pipeline `unvested`** sur les années à venir et alerte sur le **risque d'accumulation** : montrer comment le fait de ne pas vendre régulièrement fait grossir le stock et pousse les cessions futures au-dessus du seuil de **300 000 €**.
>    - **Stress test** (ex. choc de -20 %, -35 %, -50 % ou hausse de +30 % sur le cours de l'action).
>
> 3. **Module 2 — Simulation du temps d'écoulement (*Runway* fiscal sous 300 k€)** :
>    - Algorithme qui simule année par année l'écoulement des lots (`vested` puis `unvested` à mesure qu'ils deviennent disponibles) en ciblant un plafond annuel de gain d'acquisition (par défaut **300 000 €**, ajustable).
>    - Affiche : **nombre d'années estimées** pour tout écouler sous le plafond cible, part restant au-delà du plafond si le stock est trop gros, et estimation de la charge fiscale / nette dégagée par année.
>
> 4. **Module 3 — Pédagogie : "Vendre à un mauvais moment & placer" vs "Attendre le bon prix"** :
>    - Comparateur visuel interactif permettant d'ajuster :
>      - Un choc / décote sur le cours actuel (ex. vente en moins-value ou après baisse du titre).
>      - Le rendement du placement alternatif : **support sécurisé** (ex. 2,5 %) vs **placement diversifié / plus risqué** (ex. 7 %).
>      - L'horizon temporel (en années).
>    - Montre côte à côte :
>      - *Option A* : vendre (même à un cours jugé décevant, en actant la fiscalité et une éventuelle moins-value/gain réduit) et réinvestir le capital net sur un support sécurisé ou diversifié.
>      - *Option B* : attendre un hypothétique "bon prix" en laissant le capital concentré sur le titre sans réallocation diversifiée, en calculant le **taux de rebond nécessaire** pour rattraper l'Option A.
>
> 5. **Module 4 — Comparateur de scénarios & Fiche de synthèse CGP** :
>    - Comparer 3 scénarios types non prescriptifs (ex. *Statu quo*, *Lissage fiscal ≤ 300 k€/an*, *Réduction accélérée de la concentration*).
>    - Bouton **"Synthèse imprimable / PDF"** (`@media print`) générant une fiche claire, sobre et pédagogique avec le bandeau non-conseil.
>
> ## Qualité attendue
> - Code TypeScript propre, modulaire, bien typé et commenté là où la logique fiscale est subtile.
> - Aucune dépendance backend ni clé API requise.
> - Commence par proposer l'arborescence complète des fichiers, puis implémente les fichiers cœur (`tax-rules-2026.json`, moteur de calcul, composants principaux et configuration Vite/GitHub Actions).
>
> ## Extension : Prise en compte des ESPP (Employee Stock Purchase Plans)
> Ajoute le support des lots `ESPP` en plus des lots `RSU` (`vested` / `unvested`) :
> - **Modèle de données (`InstrumentType = "RSU" | "ESPP"`)** : pour un lot `ESPP`, stocker la date d'achat (`purchaseDate`), le prix payé (`purchasePricePerShare`), la juste valeur de marché à la date d'achat (`marketValueAtPurchasePerShare`, intégrant le rabais / lookback), le cours actuel/projeté (`currentPricePerShare`) et le nombre de titres (`shares`).
> - **Logique fiscale (modèle 2026)** :
>   - L'avantage lié au rabais (`(marketValueAtPurchase - purchasePrice) * shares`) est traité comme un avantage/complément de salaire acquis à l'achat (déjà intégré / imposé à l'acquisition dans le modèle par défaut, sans consommer le plafond annuel de **300 000 €** des RSU qualifiées).
>   - À la cession, calculer la **plus-value / moins-value de cession** sur la base de `marketValueAtPurchase` (pour éviter toute double imposition du rabais) et appliquer le régime des plus-values mobilières (PFU **31,4 %** — 12,8 % IR + 18,6 % prélèvements sociaux — ou option barème selon paramètres).
> - **Intégration pédagogique CGP** :
>   - Inclure les titres ESPP dans le calcul de **concentration globale** sur l'employeur et dans les scénarios d'échelonnement/réallocation.
>   - Ajouter un repère pédagogique expliquant la différence de calendrier fiscal entre rabais ESPP (imposé à l'achat) et plus-value de cession (taxée à la vente), ainsi que l'accumulation récurrente (ex. tous les 6 mois).
