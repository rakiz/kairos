import type { Lot } from "../../types/domain";
import type { StrategyResult } from "../../runway/types";
import Amount from "../Amount";

const CELL = "px-2 py-2 text-right font-serif text-table tabular whitespace-nowrap";

// Label of a ledger row: the dossier lot's label, or the refresh tranche's own label tagged as an order of magnitude.
function labelsOf(result: StrategyResult, lots: readonly Lot[]): Map<string, string> {
  const labels = new Map(lots.map((lot): [string, string] => [lot.id, lot.label]));
  for (const year of result.years) {
    for (const tranche of year.tranches) {
      if (!labels.has(tranche.lotId)) labels.set(tranche.lotId, `${tranche.label} (renouvellement, ordre de grandeur)`);
    }
  }
  return labels;
}

// Calendar of the selected strategy, read from the LEDGER: the fraction of each lot (dossier or refresh tranche) sold per year (§7.2 item 6).
export default function CalendarTable({ result, lots }: { result: StrategyResult; lots: readonly Lot[] }) {
  const years = result.years.map((row) => row.year);
  const labels = labelsOf(result, lots);
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <caption className="mb-2 text-left font-serif text-note italic text-ink-muted">
            Fraction du lot vendue chaque année (règle de simulation, pas une prévision des ventes du CGP).
          </caption>
          <thead>
            <tr className="border-b border-hair font-sans text-label tracking-[0.12em] text-ink-muted uppercase">
              <th scope="col" className="px-2 py-2 text-left font-semibold">Lot</th>
              {years.map((year) => (
                <th key={year} scope="col" className="px-2 py-2 text-right font-semibold tabular">{year}</th>
              ))}
              <th scope="col" className="px-2 py-2 text-right font-semibold">Restant</th>
            </tr>
          </thead>
          <tbody>
            {result.ledger.map((entry) => (
              <tr key={entry.lotId} className="border-b border-hair">
                <th scope="row" className="px-2 py-2 text-left font-serif text-table font-normal">{labels.get(entry.lotId) ?? entry.lotId}</th>
                {years.map((year) => {
                  const sold = entry.soldProjected[year] ?? 0;
                  return (
                    <td key={year} className={CELL} title={sold > 0 ? `${sold} actions` : undefined}>
                      {sold > 0 && entry.heldShares > 0 ? <Amount value={(sold / entry.heldShares) * 100} unit="%" /> : "—"}
                    </td>
                  );
                })}
                <td className={CELL}><Amount value={entry.remainingAtEnd} unit="actions" fractionDigits={2} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1 p-0 font-serif text-note text-ink-muted">
        {lots.flatMap((lot) => (lot.hypotheses ?? []).map((entry) => (
          <li key={`${lot.id}|${entry.field}|${entry.subject}`}>
            {`${lot.label} : ${entry.notice}${entry.fiscal ? " (hypothèse fiscale)" : ""}`}
          </li>
        )))}
      </ul>
      <p className="m-0 font-serif text-note text-ink-muted">
        Ordre de vente : heuristique. Les lots sont vendus dans l'ordre de leurs dates de cession ; le choix d'ordre ne départage que les lots qui partagent une même date.
      </p>
    </div>
  );
}
