import { useState, type ReactNode } from "react";
import type { Lot } from "../types/domain";
import { lotLatentGain, lotMarketValue, heldShares } from "../engine/portfolio";
import Amount from "./Amount";

interface LotTableProps {
  lots: readonly Lot[];
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
  // Ids of the lots that came from an import: read-only, deletion still allowed (B5).
  importedIds?: ReadonlySet<string>;
}

const HEAD = "border-b border-hair pb-2 font-sans text-label font-semibold tracking-[0.12em] uppercase text-ink-muted";
const CELL = "border-b border-hair py-3.5 align-top";
const NUM = "tabular text-right font-serif text-table";
const ACTION = "cursor-pointer border-b border-ink pb-px font-sans text-label font-semibold tracking-[0.14em] uppercase text-ink";

// Status as words (ANTI_PATTERNS B19): acquired, or not acquired with the vest date.
function statusOf(lot: Lot): ReactNode {
  if (lot.kind === "ESPP" || lot.status === "vested") return "Acquis";
  return <>Non acquis, <Amount iso={lot.vestDate} /></>;
}

function typeOf(lot: Lot): string {
  if (lot.kind === "ESPP") return "ESPP";
  return lot.isQualified ? "RSU, qualifié" : "RSU, non qualifié";
}

export default function LotTable({ lots, onEdit, onRemove, importedIds }: LotTableProps) {
  const [confirming, setConfirming] = useState<string | null>(null);

  return (
    <div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th scope="col" className={`${HEAD} text-left`}>Lot</th>
            <th scope="col" className={`${HEAD} text-left`}>Statut</th>
            <th scope="col" className={`${HEAD} text-right`}>Parts</th>
            <th scope="col" className={`${HEAD} text-right`}>Valeur de marché</th>
            <th scope="col" className={`${HEAD} text-right`}>Plus-value latente</th>
            <th scope="col" className={HEAD}><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {lots.map((lot) => (
            <tr key={lot.id}>
              <td className={CELL}>
                <p className="m-0 font-serif text-table text-ink">{lot.label}</p>
                <p className="m-0 font-serif text-note italic text-ink-muted">
                  {typeOf(lot)}
                  {lot.currency !== "EUR" && `, ${lot.currency}`}
                </p>
              </td>
              <td className={`${CELL} font-sans text-label font-semibold tracking-[0.12em] uppercase text-ink`}>
                {statusOf(lot)}
              </td>
              <td className={`${CELL} ${NUM}`}><Amount value={heldShares(lot)} /></td>
              <td className={`${CELL} ${NUM}`}>
                <Amount value={lotMarketValue(lot)} unit={lot.currency === "EUR" ? "€" : lot.currency} />
              </td>
              <td className={`${CELL} ${NUM}`}>
                <Amount value={lotLatentGain(lot)} unit={lot.currency === "EUR" ? "€" : lot.currency} />
              </td>
              <td className={`${CELL} whitespace-nowrap text-right`}>
                {confirming === lot.id ? (
                  <span className="flex justify-end gap-4">
                    <button type="button" className={ACTION} onClick={() => { onRemove(lot.id); setConfirming(null); }}>
                      Confirmer la suppression
                    </button>
                    <button type="button" className={ACTION} onClick={() => setConfirming(null)}>
                      Annuler
                    </button>
                  </span>
                ) : (
                  <span className="flex justify-end gap-4">
                    {importedIds?.has(lot.id) ? (
                      <span className="font-serif text-note italic text-ink-muted">lot importé — lecture seule</span>
                    ) : (
                      <button type="button" className={ACTION} onClick={() => onEdit(lot.id)}>
                        Modifier
                      </button>
                    )}
                    <button type="button" className={ACTION} onClick={() => setConfirming(lot.id)}>
                      Supprimer
                    </button>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
