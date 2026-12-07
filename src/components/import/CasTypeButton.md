# CasTypeButton.tsx

The « cas type » action of the Import tab: loads the demo dossier through the App's `resetDemo` (passed as `loadDemo`),
the same action as the Diagnostic tab. An empty dossier loads it at once; a filled one asks for confirmation first
(« Remplacer par le cas type », then « Confirmer le remplacement » or « Annuler »).

At the replacement confirmation the view states the re-import caveat (rev 5 §5.5/U9): manual answers are not
conserved and a new import asks for them again; a lot already present is not replaced. The same caveat is stated in Z2
and in the continuity panel.
