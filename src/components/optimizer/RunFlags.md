# RunFlags.tsx

Lines that belong to the whole run rather than to one profile.

`FatalLine`: F1 (§9.1) replaces the ranking with one French error line; the engine message is passed through `explainEngineError`/`errorLine`, as on the Runway screen.

`RunFlags`: inherited F5 data flags — « revenu hors RSU non renseigné : TMI indicatif » without a prefix, « {n} lot(s) non simulé(s) : {reason} » — the refresh report carried by the run (modelled grant years, « renouvellement {y} arrondi à 0 action », « renouvellements à partir de {y} non modélisés (sortie de l'horizon) »), and each Runway candidate's own engine message, reported rather than silently dropped (ANTI_PATTERNS #22).

`HeuristicNotice`: the mandatory §9.2 sentence, kept in the flow (not a tooltip, not a dismissible banner).
