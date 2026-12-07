import type { AssembledImport, AssembledLot, ManualInputs } from "../../io/assemble";
import type { EsppLot, HypothesisField, Lot, RsuLot } from "../../types/domain";
import { INPUT, NumberEntry, Zone } from "./CompletionFields";
import { withEntry } from "./formEntries";

interface LotCorrectionsProps {
  assembled: AssembledImport;
  manual: ManualInputs;
  onChange: (patch: Partial<ManualInputs>) => void;
}

type ChangeFn = (patch: Partial<ManualInputs>) => void;
// Zone links target the first input of a field's first hypothesis (rev 2.1 §3 B).
type FirstOf = (field: HypothesisField) => string | undefined;

const HEAD = "border-b border-hair pb-2 text-left font-sans text-label font-semibold tracking-[0.12em] uppercase text-ink-muted";
const CELL = "border-b border-hair py-2 align-top font-serif text-table text-ink";
const CELL_INPUT = "mt-0 w-full min-w-28";
const MARK = "ml-2 font-sans text-label uppercase tracking-[0.12em] text-ink-muted";
const NOTE = "mt-1 mb-0 font-serif text-note italic text-ink-muted";
const GRANT_SUMMARY = "cursor-pointer font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink-muted";

// The grant of an RSU lot is the part of its id before the vest date; every ESPP lot shares one group.
const grantOf = (lot: Lot): string => (lot.kind === "ESPP" ? "ESPP" : lot.id.slice(0, lot.id.lastIndexOf(":")));

// The hypothesis mark of one field of a lot: a default says so, a mapper proposal says "proposé". The « à vérifier »
// prefix is visible text beside the value (§3 C), and the notice (§5.3) stays visible text under it.
function Mark({ entry, field }: { entry: AssembledLot; field: HypothesisField }) {
  const hypothesis = entry.hypotheses.find((item) => item.field === field);
  if (hypothesis === undefined) return null;
  const label = hypothesis.kind === "propose" ? "proposé" : hypothesis.fiscal ? "hypothèse fiscale" : "hypothèse";
  return (
    <>
      <span className={MARK}>{`à vérifier — ${label}`}</span>
      <p className={NOTE}>{hypothesis.notice}</p>
    </>
  );
}

// One RSU tranche: the sellable date, the vest price (any tranche: a vested fallback is a fiscal default too) and the grant date.
function RsuRow({ entry, manual, onChange, first }: { entry: AssembledLot; manual: ManualInputs; onChange: ChangeFn; first: FirstOf }) {
  const lot = entry.lot as RsuLot;
  const id = lot.id;
  const sellableTarget = first("availableFromDate") === id ? `field-availableFromDate-${id}` : undefined;
  const vestTarget = first("vestPricePerShare") === id ? `field-vestPricePerShare-${id}` : undefined;
  const grantTarget = first("grantDate") === id ? `field-grantDate-${id}` : undefined;
  return (
    <tr>
      <td className={CELL}>{lot.vestDate}</td>
      <td className={`${CELL} tabular text-right`}>{lot.shares}</td>
      <td className={CELL}>
        <input id={sellableTarget} type="date" aria-label={`Disponible à partir du, ${id}`} className={INPUT} value={lot.availableFromDate}
          onChange={(event) => onChange({ sellableFromByLot: withEntry(manual.sellableFromByLot, id, event.target.value || undefined) })} />
        <Mark entry={entry} field="availableFromDate" />
      </td>
      <td className={CELL}>
        <NumberEntry id={vestTarget} label={`Prix de vest, ${id}`} unit="USD" value={manual.vestPriceByLot?.[id] ?? lot.vestPricePerShare}
          onChange={(value) => onChange({ vestPriceByLot: withEntry(manual.vestPriceByLot, id, value) })} />
        <Mark entry={entry} field="vestPricePerShare" />
      </td>
      <td className={CELL}>
        <input id={grantTarget} type="date" aria-label={`Date d'attribution, ${id}`} className={INPUT} value={lot.grantDate}
          onChange={(event) => onChange({ grantDateByLot: withEntry(manual.grantDateByLot, id, event.target.value || undefined) })} />
        <Mark entry={entry} field="grantDate" />
      </td>
    </tr>
  );
}

// One ESPP purchase: the sellable date and the payroll taxation of its discount (a fiscal default, corrected here).
function EsppRow({ entry, manual, onChange, first }: { entry: AssembledLot; manual: ManualInputs; onChange: ChangeFn; first: FirstOf }) {
  const lot = entry.lot as EsppLot;
  const id = lot.id;
  // The draft value stands in for a blocking gap: the select shows the gap, not the draft.
  const unknown = entry.pending.some((gap) => gap.blocking && gap.field === "discountTaxedViaPayroll");
  const sellableTarget = first("availableFromDate") === id ? `field-availableFromDate-${id}` : undefined;
  // The À vérifier link targets the row: the select itself carries the blocker target.
  const discountTarget = first("discountTaxedViaPayroll") === id ? `field-discountTaxedViaPayroll-${id}` : undefined;
  return (
    <tr>
      <td className={CELL}>{lot.purchaseDate}</td>
      <td className={`${CELL} tabular text-right`}>{lot.shares}</td>
      <td className={CELL}>
        <input id={sellableTarget} type="date" aria-label={`Disponible à partir du, ${id}`} className={INPUT} value={lot.availableFromDate}
          onChange={(event) => onChange({ sellableFromByLot: withEntry(manual.sellableFromByLot, id, event.target.value || undefined) })} />
        <Mark entry={entry} field="availableFromDate" />
      </td>
      <td className={CELL} id={discountTarget} tabIndex={discountTarget === undefined ? undefined : -1}>
        <select id={`field-discount-${id}`} aria-label={`Rabais ESPP, achat ${lot.purchaseDate}`} className={`${INPUT} ${CELL_INPUT}`} value={unknown ? "" : lot.discountTaxedViaPayroll ? "yes" : "no"}
          onChange={(event) => onChange({ discountTaxedByLot: withEntry(manual.discountTaxedByLot, id, event.target.value === "yes") })}>
          {unknown && <option value="" disabled>— à choisir —</option>}
          <option value="yes">Soumis à la paie</option>
          <option value="no">Non soumis</option>
        </select>
        <Mark entry={entry} field="discountTaxedViaPayroll" />
      </td>
    </tr>
  );
}

function GrantTable({ grant, entries, manual, onChange, first }: { grant: string; entries: AssembledLot[]; first: FirstOf } & Omit<LotCorrectionsProps, "assembled">) {
  return (
    <details className="border-t border-hair pt-2">
      <summary className={GRANT_SUMMARY}>Attribution {grant} ({entries.length})</summary>
      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr>
            <th className={HEAD}>Acquisition</th>
            <th className={`${HEAD} text-right`}>Quantité</th>
            <th className={HEAD}>Disponible à partir du</th>
            <th className={HEAD}>Prix de vest (USD)</th>
            <th className={HEAD}>Date d'attribution</th>
          </tr>
        </thead>
        <tbody>{entries.map((entry) => <RsuRow key={entry.lot.id} entry={entry} manual={manual} onChange={onChange} first={first} />)}</tbody>
      </table>
    </details>
  );
}

function EsppTable({ entries, manual, onChange, first }: { entries: AssembledLot[]; first: FirstOf } & Omit<LotCorrectionsProps, "assembled">) {
  return (
    <details className="border-t border-hair pt-2">
      <summary className={GRANT_SUMMARY}>Achats ESPP ({entries.length})</summary>
      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr>
            <th className={HEAD}>Achat</th>
            <th className={`${HEAD} text-right`}>Quantité</th>
            <th className={HEAD}>Disponible à partir du</th>
            <th className={HEAD}>Rabais ESPP</th>
          </tr>
        </thead>
        <tbody>{entries.map((entry) => <EsppRow key={entry.lot.id} entry={entry} manual={manual} onChange={onChange} first={first} />)}</tbody>
      </table>
    </details>
  );
}

// §6.2 zone 2: the per-lot corrections, closed by default. One dense table per grant; inline inputs carry the value the
// lot has now (the defaulted or the mapped one), with its hypothesis mark and its zone-link target where applicable.
export default function LotCorrections({ assembled, manual, onChange }: LotCorrectionsProps) {
  const rsu = assembled.lots.filter((entry) => entry.lot.kind === "RSU");
  const espp = assembled.lots.filter((entry) => entry.lot.kind === "ESPP");
  const grants = [...new Set(rsu.map((entry) => grantOf(entry.lot)))];
  const first: FirstOf = (field) => assembled.hypotheses.find((item) => item.field === field)?.subject;
  return (
    <Zone id="zone-lots" title="Lots à corriger" count={assembled.lots.length}>
      {grants.map((grant) => (
        <GrantTable key={grant} grant={grant} entries={rsu.filter((entry) => grantOf(entry.lot) === grant)} manual={manual} onChange={onChange} first={first} />
      ))}
      {espp.length > 0 && <EsppTable entries={espp} manual={manual} onChange={onChange} first={first} />}
    </Zone>
  );
}
