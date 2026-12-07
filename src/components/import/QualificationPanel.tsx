import type { EtradeImportResult } from "../../io/etrade";
import type { ManualInputs } from "../../io/assemble";
import { Zone } from "./CompletionFields";

interface QualificationPanelProps {
  result: EtradeImportResult;
  manual: ManualInputs;
  onManual: (patch: Partial<ManualInputs>) => void;
  // The À vérifier link targets the first input of the first defaulted grant (rev 2.1 §3 B).
  qualifiedTarget?: string;
}

// One answer per grant. Every grant without an answer stays not qualified (design-import-completion-ux §4 a).
function answerOf(manual: ManualInputs, grant: string): boolean | undefined {
  return manual.isQualified?.[grant];
}

// The bulk action sets every grant at once; the per-grant overrides stay in a nested closed disclosure.
function BulkAnswer({ grants, manual, onManual }: { grants: string[] } & Omit<QualificationPanelProps, "result">) {
  const allAnswered = (qualified: boolean) => grants.every((grant) => answerOf(manual, grant) === qualified);
  return (
    <div role="radiogroup" aria-label="Toutes les attributions" className="flex flex-wrap items-baseline gap-6 font-serif text-note text-ink">
      <span>Toutes les attributions sont :</span>
      <label className="flex items-baseline gap-2">
        <input type="radio" name="qualified-all" checked={allAnswered(true)} onChange={() => onManual({ isQualified: Object.fromEntries(grants.map((grant) => [grant, true])) })} />
        Qualifiées
      </label>
      <label className="flex items-baseline gap-2">
        <input type="radio" name="qualified-all" checked={allAnswered(false)} onChange={() => onManual({ isQualified: Object.fromEntries(grants.map((grant) => [grant, false])) })} />
        Non qualifiées
      </label>
    </div>
  );
}

function GrantOverride({ grant, manual, onManual, qualifiedTarget }: { grant: string } & Omit<QualificationPanelProps, "result">) {
  const answer = answerOf(manual, grant);
  const set = (qualified: boolean) => onManual({ isQualified: { ...manual.isQualified, [grant]: qualified } });
  return (
    <li role="radiogroup" aria-label={`Attribution ${grant}`} className="flex flex-wrap items-baseline gap-6 font-serif text-note text-ink">
      <span className="min-w-40">{grant}</span>
      <label className="flex items-baseline gap-2">
        <input id={qualifiedTarget === grant ? `field-isQualified-${grant}` : undefined} type="radio" name={`qualified-${grant}`} checked={answer === true} onChange={() => set(true)} />
        Qualifiée
      </label>
      <label className="flex items-baseline gap-2">
        <input type="radio" name={`qualified-${grant}`} checked={answer !== true} onChange={() => set(false)} />
        Non qualifiée
      </label>
      {answer === undefined && (
        <>
          <span className="italic text-ink-muted">par défaut</span>
          <span className="italic text-ink-muted">à vérifier — hypothèse fiscale</span>
        </>
      )}
    </li>
  );
}

// §6.2 zone 1: the qualification, closed by default. The default answer (not qualified) is an hypothesis (fiscal).
// No RSU grant, no zone: the bulk action would have no grant to answer.
export default function QualificationPanel({ result, manual, onManual, qualifiedTarget }: QualificationPanelProps) {
  const grants = [...new Set(result.rsuLots.map((lot) => lot.grantNumber))];
  if (grants.length === 0) return null;
  return (
    <Zone id="zone-qualification" title="Qualification des attributions (défaut : non qualifiée)" count={grants.length}>
      <BulkAnswer grants={grants} manual={manual} onManual={onManual} />
      <details className="border-t border-hair pt-2">
        <summary className="cursor-pointer font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink-muted">Corrections par attribution</summary>
        <ul className="mt-3 space-y-3">
          {grants.map((grant) => <GrantOverride key={grant} grant={grant} manual={manual} onManual={onManual} qualifiedTarget={qualifiedTarget} />)}
        </ul>
      </details>
    </Zone>
  );
}
