import type { RankedCandidate } from "../../optimizer/optimize";
import Amount from "../Amount";

const CELL = "px-2 py-2 text-right font-serif text-table tabular whitespace-nowrap";

// The selected plan's tranches, one row per sale, ordered by date (§9.3 B4). No chart in v1 (§9.5).
export default function PlanCalendar({ ranked }: { ranked: RankedCandidate }) {
  const tranches = [...ranked.candidate.tranches].sort((a, b) => a.saleDate.localeCompare(b.saleDate));
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <caption className="mb-2 text-left font-serif text-note italic text-ink-muted">
          Calendrier détaillé du plan choisi : cessions par année, telles que simulées (pas une prévision des ventes du CGP).
        </caption>
        <thead>
          <tr className="border-b border-hair font-sans text-label tracking-[0.12em] text-ink-muted uppercase">
            <th scope="col" className="px-2 py-2 text-left font-semibold">Année</th>
            <th scope="col" className="px-2 py-2 text-left font-semibold">Lot</th>
            <th scope="col" className="px-2 py-2 text-left font-semibold">Date de cession</th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">Actions vendues</th>
          </tr>
        </thead>
        <tbody>
          {tranches.map((tranche, index) => (
            <tr key={`${tranche.lotId}-${tranche.saleDate}-${index}`} className="border-b border-hair">
              <th scope="row" className="px-2 py-2 text-left font-serif text-table font-normal tabular"><Amount value={tranche.year} /></th>
              <td className="px-2 py-2 font-serif text-table">{tranche.label}</td>
              <td className="px-2 py-2 font-serif text-table"><Amount iso={tranche.saleDate} /></td>
              <td className={CELL}><Amount value={tranche.shares} unit="actions" fractionDigits={2} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
