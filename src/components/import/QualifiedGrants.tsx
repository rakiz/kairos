import type { EtradeImportResult } from "../../io/etrade";
import type { ManualInputs } from "../../io/assemble";
import { KICKER } from "./CompletionFields";

interface QualifiedGrantsProps {
  result: EtradeImportResult;
  manual: ManualInputs;
  onChange: (grant: string, qualified: boolean) => void;
}

// Q1, blocking: one answer per RSU grant. No default: an unanswered grant blocks the commit.
export default function QualifiedGrants({ result, manual, onChange }: QualifiedGrantsProps) {
  const grants = [...new Set(result.rsuLots.map((lot) => lot.grantNumber))];
  if (grants.length === 0) return null;
  return (
    <section aria-label="Qualification des attributions" className="border-t border-ink pt-4">
      <p className={KICKER}>Attributions qualifiées (bloquant)</p>
      <ul className="mt-2 space-y-3">
        {grants.map((grant) => {
          const answer = manual.isQualified?.[grant];
          return (
            <li key={grant} role="radiogroup" aria-label={`Attribution ${grant}`} className="flex flex-wrap items-baseline gap-6 font-serif text-note text-ink">
              <span className="min-w-40">{grant}</span>
              <label className="flex items-baseline gap-2">
                <input type="radio" name={`qualified-${grant}`} checked={answer === true} onChange={() => onChange(grant, true)} />
                Qualifiée
              </label>
              <label className="flex items-baseline gap-2">
                <input type="radio" name={`qualified-${grant}`} checked={answer === false} onChange={() => onChange(grant, false)} />
                Non qualifiée
              </label>
              {answer === undefined && <span className="italic text-ink-muted">non renseignée</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
