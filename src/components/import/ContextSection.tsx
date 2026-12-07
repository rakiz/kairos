import type { ClientContext } from "../../types/domain";
import ContextForm from "../ContextForm";
import { KICKER, NOTE } from "./CompletionFields";

interface ContextSectionProps {
  context: ClientContext;
  saved: boolean;
  onSave: (context: ClientContext) => void;
  // The past-sale years of the import and the horizon year: each gets a capital-gains regime (default PFU).
  regimeYears: readonly number[];
  // Derived from the assembled lots (a payroll-taxed ESPP discount): the form does not ask for it.
  esppExcludedFromGrossIncome: boolean;
}

// The ClientContext fields (§7.2) the user sets: the wave-2 ContextForm, plus the regime per year. esppExcludedFromGrossIncome
// is derived from the lots and is not asked. Required before simulation only; they do not block the commit.
// The context is validated ALONE (attempt 9.7): the draft lots of the import are not part of this form's check.
export default function ContextSection({ context, saved, onSave, regimeYears, esppExcludedFromGrossIncome }: ContextSectionProps) {
  return (
    <details id="zone-context" className="border-t border-ink pt-4">
      <summary className={`${KICKER} cursor-pointer`}>Contexte client, requis avant simulation</summary>
      <p className={`${NOTE} mt-3`}>{saved ? "Contexte enregistré pour cet import." : "Non enregistré : les valeurs actuelles du dossier sont conservées à l'import."}</p>
      <div className="mt-4">
        <ContextForm lots={[]} context={context} onSave={onSave} regimeYears={regimeYears} hideEsppFlag esppExcludedFromGrossIncome={esppExcludedFromGrossIncome} />
      </div>
    </details>
  );
}
