# Comparaison des trois directions et recommandation

Maquettes : `a.html` (éditorial patrimonial), `b.html` (instrument de précision), `c.html` (gravure privée). Détails par direction : `a.md`, `b.md`, `c.md`.

Méthode : les trois maquettes ont été rendues dans Chrome (headless, 1440 px) et relues à l'écran. Les polices sont chargées depuis Google Fonts. Non vérifié : rendu Safari et Firefox, impression réelle, lisibilité projetée à 1 m, fonctionnalités `tnum`/`lnum` des polices (voir hypothèses ci-dessous).

## Tableau comparatif

| Critère | A. Éditorial patrimonial | B. Instrument de précision | C. Gravure privée |
|---|---|---|---|
| Impact en rendez-vous | Fort : une page datée, une valeur mise en avant. Risque de « beau mais lent » | Très fort sur la lecture : chiffres monospace alignés, seuil en rouge. Lecture à distance la meilleure des trois | Fort sur la gravité, faible sur la rapidité de lecture (Garamond fin à 14–17 px) |
| Lisibilité des chiffres | Bonne : Newsreader en `tabular-nums`, grands chiffres à `opsz` 72. Tableau à surveiller en petite taille | Excellente : IBM Plex Mono, alignement garanti par la chasse fixe | Moyenne à surveiller : Garamond en chiffres elzéviriens par défaut, `lnum` requis |
| Fidélité print (D14) | Très bonne : le design est pensé pour le papier, couleur non nécessaire | Bonne : grille retirée en `@media print`, chiffres lisibles en noir | Très bonne : cadre et Garamond s'impriment bien, fond à retirer |
| Risque de cliché | Moyen : « presse éco en ligne » possible si le masthead s'alourdit | Moyen à élevé : « dashboard Swiss » si les cartes et les badges se multiplient | Élevé : garamond + vert + bronze + cadre = codes des sites de banque privée |
| Effort d'intégration Tailwind v4 | Moyen : 7 tokens `@theme`, 2 familles, `tabular-nums` (présent dans Tailwind v4, vérifié dans `node_modules`), CSS print | Moyen : 7 tokens, 2 familles, graticule en `background-image` à désactiver en print | Moyen+ : petites capitales non fournies par Tailwind (utilitaire à écrire), `lnum` et `tnum` à combiner |
| Compatibilité Recharts | Bonne (style à passer en props) | Très bonne (CartesianGrid natif) | Bonne, mais les petites capitales demandent des ticks personnalisés |

Contrastes calculés (formule WCAG, pas mesurés sur écran) : texte principal et secondaire supérieurs à 4,5:1 dans les trois palettes ; le bronze de C est à 4,6:1, limite AA pour le texte courant, à réserver aux filets, numéros et unités.

## Faits du dépôt qui pèsent sur le choix

- Les quatre onglets (`src/App.tsx:4`) et le `role="note"` du bandeau (`src/components/DisclaimerBanner.tsx:3`) sont conservés dans les trois maquettes.
- Le bandeau actuel est ambré (`DisclaimerBanner.tsx:3`) : les trois directions le remplacent par un traitement sobre, ce qui est un changement visible à acter.
- `src/index.css` ne contient que `@import "tailwindcss";` : il n'y a pas de tokens de thème ni de chargement de polices aujourd'hui. Les trois directions partent de zéro sur ce point, donc le coût est comparable.
- Recharts est exigé par SPEC.md:51 mais absent de `package.json` : l'ajout de la dépendance est nécessaire dans les trois cas et ne départage pas les directions.
- Les montants des maquettes sont fictifs (lots 810 720 €, 354 690 €, 194 235 €, total 1 359 645 €, concentration 68 %, stock RSU 1,2 M€ cohérents entre eux). Ils ne sont pas calculés par le moteur (D15).

## Risque transverse à traiter quelle que soit la direction : les polices

Les maquettes chargent les polices depuis `fonts.googleapis.com`. Le produit se revendique « 100 % local » et « aucune donnée sortante ». Une requête de police ne transporte pas de donnée client (seulement l'adresse IP du poste et la visite), mais elle contredit la promesse « aucune donnée sortante » (SPEC.md:46) et le README CGP prévu en Phase 4 (TODO.md). Recommandation : auto-héberger les fichiers woff2 dans le build (`public/fonts/` ou paquets `@fontsource`) avant toute mise en production, et vérifier que la page reste correcte hors ligne. Ce point s'applique aux trois directions de la même façon.

## Hypothèses ouvertes (non vérifiées)

1. Newsreader (A) expose `tnum` et `lnum` dans la version servie par Google Fonts.
2. EB Garamond (C) expose `lnum`, `tnum` et `smcp` de façon réelle (pas de petites capitales synthétiques).
3. Archivo (B) sert l'axe `wdth` dans la plage demandée.
4. Lisibilité projetée à 1 m sur laptop partagé : non testée pour aucune direction.

## Recommandation

Je recommande **A (éditorial patrimonial)** comme point de départ, à condition de valider l'hypothèse 1 et un test de lecture à 1 m avant de figer le choix. Elle est la seule des trois dont le papier et l'écran racontent la même chose sans effort (D14), elle s'écarte des codes « dashboard » comme de ceux de la banque privée, et son risque principal (lisibilité des petits chiffres) se corrige par une règle typographique, alors que celui de C (cliché de la banque privée) ne se corrige pas. B reste la meilleure option si la lecture à distance prime sur la personnalité, et doit être reconsidérée si le test à 1 m tourne en faveur des chiffres monospace.

La décision reste la vôtre : ce document ne tranche pas la direction retenue pour le produit.
