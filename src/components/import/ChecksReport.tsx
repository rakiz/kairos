import type { EtradeImportResult } from "../../io/etrade";
import { RESIDUAL_LABEL, rejectedLabel } from "../../io/importInput";
import Amount from "../Amount";

interface ChecksReportProps {
  result: EtradeImportResult;
}

const KICKER = "font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";
const ROW = "border-b border-hair py-2 font-serif text-note text-ink";

// Checks, residuals and rejected rows (§7.4 step 5). Status as words: conforme / écart; never colour alone.
export default function ChecksReport({ result }: ChecksReportProps) {
  const conflicts = result.conflicts.filter((conflict) => !conflict.subject.startsWith("snapshot grant"));
  return (
    <div className="mt-8 space-y-8">
      <section aria-label="Contrôles de réconciliation" className="border-t border-ink pt-4">
        <p className={KICKER}>Contrôles de réconciliation</p>
        <ul>
          {result.checks.map((check) => (
            <li key={check.name} className={`${ROW} flex justify-between gap-4`}>
              <span>{check.name}</span>
              <span className="tabular">
                <Amount value={check.expected} /> attendus, <Amount value={check.actual} /> relevés, {check.ok ? "conforme" : "écart"}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Résiduels" className="border-t border-ink pt-4">
        <p className={KICKER}>Résiduels de vente</p>
        {result.residuals.length === 0 && <p className="mt-2 font-serif text-note italic text-ink-muted">Aucun résiduel.</p>}
        <ul>
          {result.residuals.map((residual, index) => (
            <li key={`${residual.saleDate}-${index}`} className={ROW}>
              {residual.saleDate} : <Amount value={residual.quantity} unit="sh" /> ; {RESIDUAL_LABEL[residual.kind]}
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Rejets et conflits" className="border-t border-ink pt-4">
        <p className={KICKER}>Lignes rejetées et conflits</p>
        {result.rejected.length === 0 && conflicts.length === 0 && <p className="mt-2 font-serif text-note italic text-ink-muted">Aucun rejet, aucun conflit.</p>}
        <ul>
          {result.rejected.map((entry, index) => (
            <li key={`rejected-${index}`} className={ROW}>{rejectedLabel(entry)} : {entry.reason}</li>
          ))}
          {conflicts.map((conflict, index) => (
            <li key={`conflict-${index}`} className={ROW}>{conflict.subject} : {conflict.detail}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
