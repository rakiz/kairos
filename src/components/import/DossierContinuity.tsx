import { nonSimulableLots } from "../../io/assemble";
import type { ImportSummary } from "../../io/completion";
import { distinctHypotheses } from "../../io/hypotheses";
import type { ClientContext, Lot } from "../../types/domain";

// The panel reads only the persisted dossier: the session gate is a different count source (design §3 E, M4).
export interface ContinuityCounts {
  rsu: number;
  espp: number;
  years: number;
  hypotheses: number;
  fiscal: number;
  usd: number;
}

export function continuityOf(lots: readonly Lot[], clientContext: ClientContext): ContinuityCounts {
  const hypotheses = distinctHypotheses([
    ...lots.flatMap((lot) => lot.hypotheses ?? []),
    ...clientContext.realizedGains.flatMap((gain) => gain.hypotheses ?? []),
  ]);
  return {
    rsu: lots.filter((lot) => lot.kind === "RSU").length,
    espp: lots.filter((lot) => lot.kind === "ESPP").length,
    years: clientContext.realizedGains.length,
    hypotheses: hypotheses.length,
    fiscal: hypotheses.filter((entry) => entry.fiscal).length,
    usd: nonSimulableLots(lots).length,
  };
}

function reportDetails(report: ImportSummary): string {
  const parts = [`${report.sales} vente(s) après horizon`, `${report.realizedYears} année(s) de plus-values`];
  if (report.skippedYears > 0) parts.push(`${report.skippedYears} année(s) non reprise(s)`);
  if (report.droppedLines > 0) parts.push(`${report.droppedLines} ligne(s) rejetée(s) ou en conflit`);
  if (report.skippedLotIds.length > 0) {
    parts.push(`${report.skippedLotIds.length} lot(s) ignoré(s), identifiant déjà présent : ${report.skippedLotIds.join(", ")}`);
  }
  return `${parts.join(", ")}.`;
}

export interface DossierContinuityProps {
  lots: readonly Lot[];
  clientContext: ClientContext;
  report: ImportSummary | null;
  // The App passes the exported persistence flag; the wording depends on this value alone.
  persisted: boolean;
  onDiagnostic: () => void;
}

const NOTE = "m-0 font-serif text-note text-ink-muted";

export default function DossierContinuity({ lots, clientContext, report, persisted, onDiagnostic }: DossierContinuityProps) {
  const counts = continuityOf(lots, clientContext);
  if (counts.rsu === 0 && counts.espp === 0 && counts.years === 0 && report === null) return null;
  return (
    <section id="zone-dossier" aria-label="Dossier chargé" className="space-y-1 border-b border-hair pb-4">
      <p className="m-0 font-serif text-note text-ink">
        {`Dossier chargé : ${counts.rsu} lot(s) RSU, ${counts.espp} lot(s) ESPP, ${counts.years} année(s) de plus-values.`}
      </p>
      {counts.hypotheses > 0 && (
        <p className={NOTE}>{`${counts.hypotheses} valeur(s) à vérifier, dont ${counts.fiscal} à effet fiscal.`}</p>
      )}
      <p className={NOTE}>{persisted ? "Enregistré sur cet appareil." : "Session seule : un rechargement de la page efface ce dossier."}</p>
      {counts.usd > 0 && <p className={NOTE}>{`${counts.usd} lot(s) USD : non simulable tant que non convertie au dossier.`}</p>}
      {lots.length > 0 && (
        <p className={NOTE}>Un nouvel import ne remplace pas un lot déjà présent. Les réponses saisies ici ne sont pas conservées : un nouvel import les redemande.</p>
      )}
      {report !== null && (
        <>
          {report.skippedLotIds.length > 0 && (
            <p role="status" className="m-0 font-serif text-note text-ink">Aucun lot ajouté : identifiant(s) déjà présent(s).</p>
          )}
          {report.rsuLots + report.esppLots > 0 && (
            <p role="status" className="m-0 font-serif text-note text-ink">
              {`Import ajouté : ${report.rsuLots} lot(s) RSU, ${report.esppLots} lot(s) ESPP.`}
            </p>
          )}
          <p className={NOTE}>{reportDetails(report)}</p>
        </>
      )}
      <button type="button" className="inline-block cursor-pointer font-sans text-label font-semibold tracking-[0.14em] text-ink underline uppercase"
        onClick={(event) => { event.preventDefault(); onDiagnostic(); }}>
        Voir le diagnostic
      </button>
    </section>
  );
}
