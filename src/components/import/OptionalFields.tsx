import type { AssembledImport } from "../../io/assemble";
import type { OptionalInputs, OptionalLotFields } from "../../io/completion";
import { Acknowledge, KICKER, LABEL, INPUT, NOTE, NumberEntry, TextEntry } from "./CompletionFields";

interface OptionalFieldsProps {
  assembled: AssembledImport;
  optional: OptionalInputs;
  onChange: (lotId: string, patch: OptionalLotFields) => void;
}

// Non-blocking (§7.4.7): holder, ageDate, plannedSaleYear (RSU), D19 declared-absent fields. Empty = the default.
export default function OptionalFields({ assembled, optional, onChange }: OptionalFieldsProps) {
  return (
    <section aria-label="Champs facultatifs" className="space-y-6">
      <p className={KICKER}>Facultatif, sans effet sur la validation</p>
      {assembled.lots.map(({ lot }) => {
        const current = optional[lot.id] ?? {};
        return (
          <div key={lot.id} className="space-y-3 border-b border-hair pb-4">
            <p className="m-0 font-serif text-table text-ink">{lot.label} <span className={NOTE}>{lot.id}</span></p>
            <TextEntry label="Titulaire" value={current.holder ?? ""} onChange={(holder) => onChange(lot.id, { holder })} />
            {lot.kind === "RSU" && (
              <>
                <label className="block">
                  <span className={LABEL}>Date d'âge</span>
                  <input type="date" className={INPUT} value={current.ageDate ?? ""} onChange={(event) => onChange(lot.id, { ageDate: event.target.value || undefined })} />
                </label>
                <NumberEntry label="Année de cession prévue" value={current.plannedSaleYear} onChange={(plannedSaleYear) => onChange(lot.id, { plannedSaleYear: plannedSaleYear === undefined ? undefined : Math.trunc(plannedSaleYear) })} />
              </>
            )}
            <NumberEntry label="Performance financière" value={current.financialPerformance} onChange={(financialPerformance) => onChange(lot.id, { financialPerformance })} />
            <Acknowledge label="Pas de risque de perte (exception D19)" checked={current.lossRiskAbsent === true} onChange={(lossRiskAbsent) => onChange(lot.id, { lossRiskAbsent })} />
          </div>
        );
      })}
    </section>
  );
}
