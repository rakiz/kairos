import type { EtradeImportResult } from "../../io/etrade";
import { RESIDUAL_LABEL, rejectedLabel } from "../../io/importInput";
import Amount from "../Amount";
import { Zone } from "./CompletionFields";

interface ChecksReportProps {
  result: EtradeImportResult;
  // "read": the read-back sections (§6.2 zone 4); "rejects": the rejected rows and conflicts (zone 5).
  part: "read" | "rejects";
}

const KICKER = "font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";
const ROW = "border-b border-hair py-2 font-serif text-note text-ink";

function ReadSections({ result }: ChecksReportProps) {
  return (
    <>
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
    </>
  );
}

// The rejected rows and the conflicts: the information is in the files but malformed or contradicted by another view;
// the tool refuses to guess, so the line stays with the list (§6.2 zone 5).
// The conflicts of the rejects zone: snapshot-grant differences belong to SnapshotSelector, not here.
export function keptConflicts(result: EtradeImportResult): EtradeImportResult["conflicts"] {
  return result.conflicts.filter((conflict) => !conflict.subject.startsWith("snapshot grant"));
}

// The dropped lines the summary and the zone badge both count (§6.4, one count source).
export function droppedLinesOf(result: EtradeImportResult): number {
  return result.rejected.length + keptConflicts(result).length;
}

function RejectSections({ result }: ChecksReportProps) {
  const conflicts = keptConflicts(result);
  const count = droppedLinesOf(result);
  return (
    <Zone id="zone-rejects" title="Lignes rejetées et conflits (r / c)" count={count}>
      <p className="m-0 font-serif text-note italic text-ink-muted">
        L'information figure dans les fichiers, mais elle est mal formée ou contredit une autre vue : l'outil ne la devine pas.
      </p>
      {count === 0 && <p className="m-0 font-serif text-note italic text-ink-muted">Aucun rejet, aucun conflit.</p>}
      {/* The row ids are the Z2 link targets; their numbering is the same source order gate.ts uses. */}
      <ul>
        {result.rejected.map((entry, index) => (
          <li key={`rejected-${index}`} id={`line-rejected-${index}`} tabIndex={-1} className={ROW}>{rejectedLabel(entry)} : {entry.reason}</li>
        ))}
        {conflicts.map((conflict, index) => (
          <li key={`conflict-${index}`} id={`line-conflict-${index}`} tabIndex={-1} className={ROW}>{conflict.subject} : {conflict.detail}</li>
        ))}
      </ul>
    </Zone>
  );
}

// Checks, residuals and rejected rows (§7.4 step 5). Status as words: conforme / écart; never colour alone.
export default function ChecksReport(props: ChecksReportProps) {
  if (props.part === "rejects") return <RejectSections {...props} />;
  return <div className="space-y-8"><ReadSections {...props} /></div>;
}
