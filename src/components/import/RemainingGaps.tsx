import type { AssembledImport, ManualInputs, PendingField } from "../../io/assemble";
import { KICKER, NOTE, NumberEntry } from "./CompletionFields";
import { withEntry } from "./formEntries";

interface RemainingGapsProps {
  assembled: AssembledImport;
  manual: ManualInputs;
  onChange: (patch: Partial<ManualInputs>) => void;
}

// Year gaps and residual sale prices are completed in the years zone (design-import-completion-ux §6.3). The ESPP
// payroll discount is completed by its select in the lots zone (§6.2 zone 2).
const YEAR_ZONE_FIELDS = new Set(["qualifiedGain", "acknowledgement"]);
const isYearZoneGap = (gap: PendingField): boolean => YEAR_ZONE_FIELDS.has(gap.field) || gap.field.startsWith("residual sale price");
const isLotsZoneGap = (gap: PendingField): boolean => gap.field === "discountTaxedViaPayroll";

function gapText(gap: PendingField): string {
  return `${gap.subject}, ${gap.field}`;
}

// The blocking gaps the files cannot supply, one line each. File-side gaps have no zone to link to: the value is
// corrected in the source file, not in the form.
function GapLines({ gaps }: { gaps: PendingField[] }) {
  return (
    <ul className="m-0 list-none space-y-1 p-0 font-serif text-note text-ink">
      {gaps.map((gap) => (
        <li key={`${gap.subject}-${gap.field}`}>
          {isYearZoneGap(gap) && <a className="underline" href="#zone-years">À compléter dans les années : {gapText(gap)}.</a>}
          {isLotsZoneGap(gap) && <a className="underline" href="#zone-lots">À compléter dans les lots : {gapText(gap)}.</a>}
          {!isYearZoneGap(gap) && !isLotsZoneGap(gap) && <>À compléter dans le fichier source : {gapText(gap)}.</>}
        </li>
      ))}
    </ul>
  );
}

// D19, additive: only for a lot whose pre-horizon part has no price. The entry completes the derived budget.
function BudgetAddends({ assembled, manual, onChange }: RemainingGapsProps) {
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

// Visible at the top of the completion: the blocking entries that remain (design-import-completion-ux §6.3, W5).
export default function RemainingGaps({ assembled, manual, onChange }: RemainingGapsProps) {
  const gaps = assembled.pending.filter((gap) => gap.blocking && gap.field !== "performanceBudgetConsumed");
  return (
    <section aria-label="Éléments bloquants" id="zone-remaining" className="border-t border-ink pt-4 space-y-2">
      <p className={KICKER}>Éléments bloquants</p>
      {assembled.pending.every((gap) => !gap.blocking) && <p className={NOTE}>Aucun élément bloquant.</p>}
      <GapLines gaps={gaps} />
      <BudgetAddends assembled={assembled} manual={manual} onChange={onChange} />
    </section>
  );
}
