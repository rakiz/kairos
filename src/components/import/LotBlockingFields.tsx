import type { AssembledImport, ManualInputs } from "../../io/assemble";
import type { EtradeImportResult } from "../../io/etrade";
import { rsuLotId, esppLotId } from "../../io/assemble";
import Amount from "../Amount";
import { KICKER, LABEL, INPUT, NOTE, NumberEntry } from "./CompletionFields";

interface LotBlockingFieldsProps {
  result: EtradeImportResult;
  assembled: AssembledImport;
  manual: ManualInputs;
  onChange: (patch: Partial<ManualInputs>) => void;
}

// Gaps this section fills (§7.4.7). Any other blocking gap is listed as text: the gate stays closed and says why.
const HANDLED = new Set([
  "isQualified",
  "vestPricePerShare",
  "availableFromDate",
  "performanceBudgetConsumed",
  "acknowledgement",
  "capitalGains",
  "grantDate",
  "discountTaxedViaPayroll",
]);

// Unvested vest prices: the account-price proposal is accepted with one action, or edited in the number field (W5).
function VestProposals({ result, manual, onChange }: Omit<LotBlockingFieldsProps, "assembled">) {
  const pending = result.rsuLots.filter((lot) => lot.status === "unvested" && lot.vestPricePerShare.value === null && lot.vestPricePerShare.proposal !== null);
  if (pending.length === 0) return null;
  return (
    <div className="mt-4 space-y-4">
      {pending.map((lot) => {
        const id = rsuLotId(lot);
        const proposal = lot.vestPricePerShare.proposal ?? 0;
        const accepted = manual.vestPriceByLot?.[id];
        return (
          <div key={id} className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr] md:items-end">
            <p className={`${NOTE} m-0`}>{lot.grantNumber}, acquisition {lot.vestDate} : proposition <Amount value={proposal} unit="USD" fractionDigits={2} /></p>
            <button type="button" className="font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink border-b border-ink" onClick={() => onChange({ vestPriceByLot: { ...manual.vestPriceByLot, [id]: proposal } })}>
              Accepter la proposition de prix de vest
            </button>
            <NumberEntry label="ou corriger (USD)" value={accepted} onChange={(value) => onChange({ vestPriceByLot: withEntry(manual.vestPriceByLot, id, value) })} />
          </div>
        );
      })}
    </div>
  );
}

// Grant dates the mapper did not find: an ISO date entered by the user (blocking until set).
function GrantDates({ assembled, manual, onChange }: Omit<LotBlockingFieldsProps, "result">) {
  const lots = assembled.pending.filter((gap) => gap.field === "grantDate");
  return (
    <>
      {lots.map((gap) => (
        <label key={gap.subject} className="mt-4 block">
          <span className={LABEL}>Date d'attribution, {gap.subject}</span>
          <input type="date" className={INPUT} value={manual.grantDateByLot?.[gap.subject] ?? ""}
            onChange={(event) => onChange({ grantDateByLot: withEntry(manual.grantDateByLot, gap.subject, event.target.value || undefined) })} />
        </label>
      ))}
    </>
  );
}

// W5: the payroll taxation of an ESPP discount is proposed (true), never assumed. Accepted with one action, or
// corrected in the select; blocking until one of the two.
function DiscountProposals({ result, manual, onChange }: Omit<LotBlockingFieldsProps, "assembled">) {
  const pending = result.esppLots.filter((lot) => lot.discountTaxedViaPayroll.value === null && lot.discountTaxedViaPayroll.proposal !== null);
  if (pending.length === 0) return null;
  return (
    <div className="mt-4 space-y-4">
      {pending.map((lot) => {
        const id = esppLotId(lot);
        const proposal = lot.discountTaxedViaPayroll.proposal ?? true;
        const accepted = manual.discountTaxedByLot?.[id];
        return (
          <div key={id} className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr] md:items-end">
            <p className={`${NOTE} m-0`}>Achat {lot.purchaseDate} : rabais ESPP soumis à la paie, proposition {proposal ? "oui" : "non"}.</p>
            <button type="button" className="font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink border-b border-ink" onClick={() => onChange({ discountTaxedByLot: { ...manual.discountTaxedByLot, [id]: proposal } })}>
              Accepter la proposition de soumission à la paie
            </button>
            <label className="block">
              <span className={LABEL}>ou corriger, achat {lot.purchaseDate}</span>
              <select className={INPUT} value={accepted === undefined ? "" : accepted ? "yes" : "no"}
                onChange={(event) => onChange({ discountTaxedByLot: withEntry(manual.discountTaxedByLot, id, event.target.value === "" ? undefined : event.target.value === "yes") })}>
                <option value="">Choisir</option>
                <option value="yes">Oui, soumis à la paie</option>
                <option value="no">Non</option>
              </select>
            </label>
          </div>
        );
      })}
    </div>
  );
}

// §5.2: the sellable date where the precedence found none.
function SellableDates({ result, manual, onChange }: Omit<LotBlockingFieldsProps, "assembled">) {
  const lots = [...result.rsuLots.map((lot) => ({ id: rsuLotId(lot), tracked: lot.sellableFromDate })), ...result.esppLots.map((lot) => ({ id: esppLotId(lot), tracked: lot.sellableFromDate }))]
    .filter((entry) => entry.tracked.value === null);
  return (
    <>
      {lots.map((entry) => (
        <label key={entry.id} className="mt-4 block">
          <span className={LABEL}>Disponible à partir du, {entry.id}</span>
          <input type="date" className={INPUT} value={manual.sellableFromByLot?.[entry.id] ?? ""}
            onChange={(event) => onChange({ sellableFromByLot: { ...manual.sellableFromByLot, [entry.id]: event.target.value } })} />
        </label>
      ))}
    </>
  );
}

// D19, additive: only for a lot whose pre-horizon part has no price. The entry completes the derived budget.
function BudgetAddends({ assembled, manual, onChange }: Omit<LotBlockingFieldsProps, "result">) {
  const lots = assembled.pending.filter((gap) => gap.field === "performanceBudgetConsumed");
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

// Blocking gaps outside this form: named, so the closed gate can be understood.
function UncoveredGaps({ assembled }: { assembled: AssembledImport }) {
  const gaps = assembled.pending.filter((gap) => gap.blocking && !HANDLED.has(gap.field) && !gap.field.startsWith("residual sale price"));
  if (gaps.length === 0) return null;
  return (
    <ul className="mt-4 space-y-1 font-serif text-note text-ink">
      {gaps.map((gap) => <li key={`${gap.subject}-${gap.field}`}>À compléter dans le fichier source : {gap.subject}, {gap.field}.</li>)}
    </ul>
  );
}

export default function LotBlockingFields(props: LotBlockingFieldsProps) {
  const { assembled, ...rest } = props;
  return (
    <section aria-label="Champs des lots" className="border-t border-ink pt-4">
      <p className={KICKER}>Lots (bloquant)</p>
      <VestProposals {...rest} />
      <DiscountProposals {...rest} />
      <GrantDates assembled={assembled} manual={rest.manual} onChange={rest.onChange} />
      <SellableDates {...rest} />
      <BudgetAddends assembled={assembled} manual={rest.manual} onChange={rest.onChange} />
      <UncoveredGaps assembled={assembled} />
    </section>
  );
}

// Immutable record write; an entry cleared to undefined is removed, so an empty field stays a blocking gap.
export function withEntry<T>(record: Record<string, T> | undefined, key: string, value: T | undefined): Record<string, T> {
  const next = { ...record };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}
