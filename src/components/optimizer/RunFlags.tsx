import type { OptimizeResult } from "../../optimizer/optimize";
import type { ClientContext } from "../../types/domain";
import { errorLine, explainEngineError } from "../../util/engineMessages";

const NOTE = "m-0 font-serif text-note italic text-ink-muted";

// F1 (§9.1): a global fatal line replaces the whole ranking; nothing is shown as a plan.
export function FatalLine({ message }: { message: string }) {
  return (
    <div className="col-span-12 border-l-2 border-ink py-1 pl-5 font-serif text-note text-ink">
      <p className="m-0 font-sans text-label font-semibold tracking-[0.14em] uppercase">Erreur</p>
      <p className="m-0">Optimisation non calculée : la saisie ou le dossier est invalide.</p>
      <p className="m-0">{errorLine(explainEngineError(message).text)}</p>
    </div>
  );
}

// Inherited F5 data flags and the three Runway candidates' own engine messages (§9.1).
export default function RunFlags({ result, ctx, notSimulated, reasons }: {
  result: OptimizeResult;
  ctx: ClientContext;
  notSimulated: number;
  reasons: readonly string[];
}) {
  const items: string[] = [];
  if (ctx.annualGrossIncome === 0) items.push("revenu hors RSU non renseigné : TMI indicatif");
  if (notSimulated > 0) items.push(`${notSimulated} lot(s) non simulé(s) : ${reasons.join(" ; ") || "conversion en attente"}`);
  const { refresh } = result;
  if (refresh.modelledGrants.length > 0) items.push(`Renouvellements modélisés : ${refresh.modelledGrants.join(", ")}.`);
  for (const year of refresh.grantsRoundedToZero) items.push(`renouvellement ${year} arrondi à 0 action : la valeur saisie ne donne aucune action.`);
  if (refresh.unmodelledGrantsFrom !== null) items.push(`renouvellements à partir de ${refresh.unmodelledGrantsFrom} non modélisés (sortie de l'horizon).`);
  for (const [strategy, message] of Object.entries(result.runwayErrors)) {
    items.push(`Candidat Runway ${strategy} : ${errorLine(explainEngineError(message).text)}`);
  }
  if (items.length === 0) return null;
  return (
    <ul className="m-0 col-span-12 flex list-none flex-col gap-1 p-0 font-serif text-note text-ink">
      {items.map((item) => <li key={item}>{item}</li>)}
    </ul>
  );
}

// The heuristic notice stays in the flow, not in a tooltip or a footer (§9.2).
export function HeuristicNotice() {
  return <p className={NOTE}>Heuristique pédagogique, non optimale : le plan est le meilleur trouvé par recherche locale sur une grille de rythmes, pas un optimum prouvé.</p>;
}
