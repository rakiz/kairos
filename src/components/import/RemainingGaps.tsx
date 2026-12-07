import type { AssembledImport, ManualInputs } from "../../io/assemble";
import { NOTE, NumberEntry } from "./CompletionFields";
import { withEntry } from "./formEntries";

interface BudgetAddendsProps {
  assembled: AssembledImport;
  manual: ManualInputs;
  onChange: (patch: Partial<ManualInputs>) => void;
}

// D19: only for a lot whose pre-horizon part has no price. The entry stays inline in Z2, so it needs no zone link.
export function BudgetAddends({ assembled, manual, onChange }: BudgetAddendsProps) {
  const lots = assembled.pending.filter((gap) => gap.blocking && gap.field === "performanceBudgetConsumed");
  return (
    <>
      {lots.map((gap) => (
        <div key={gap.subject} className="mt-4">
          <NumberEntry label={`Complément au budget déjà dérivé, ${gap.subject} (devise non vérifiée)`} value={manual.budgetConsumedByLot?.[gap.subject]}
            onChange={(value) => onChange({ budgetConsumedByLot: withEntry(manual.budgetConsumedByLot, gap.subject, value) })} />
          <p className={NOTE}>S'ajoute au budget dérivé des ventes pricées ; réservé à la part non pricée de ce lot.</p>
        </div>
      ))}
    </>
  );
}
