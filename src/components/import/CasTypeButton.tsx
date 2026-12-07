import { useState } from "react";

interface CasTypeButtonProps {
  // Number of lots in the dossier: an empty dossier loads the demo at once, a filled one asks for confirmation.
  lotCount: number;
  loadDemo: () => void;
}

const ACTION = "cursor-pointer border-b border-ink pb-px font-sans text-label font-semibold tracking-[0.14em] text-ink uppercase";

// Loads the « Cas type Tech » demo (the same action as the Diagnostic tab), replacing the dossier only after confirmation.
export default function CasTypeButton({ lotCount, loadDemo }: CasTypeButtonProps) {
  const [confirming, setConfirming] = useState(false);

  if (lotCount === 0) {
    return <button type="button" className={ACTION} onClick={loadDemo}>Charger le cas type</button>;
  }
  if (!confirming) {
    return <button type="button" className={ACTION} onClick={() => setConfirming(true)}>Remplacer par le cas type</button>;
  }
  return (
    <span className="inline-flex flex-wrap items-baseline gap-4">
      <button type="button" className={ACTION} onClick={() => { setConfirming(false); loadDemo(); }}>Confirmer le remplacement</button>
      <button type="button" className={ACTION} onClick={() => setConfirming(false)}>Annuler</button>
      <span className="w-full font-serif text-note italic text-ink-muted">
        Les réponses saisies ici ne sont pas conservées : un nouvel import les redemande. Un lot déjà présent n'est pas remplacé (identifiant).
      </span>
    </span>
  );
}
