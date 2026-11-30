import { useState, type ReactNode } from "react";
import type { Lot } from "../types/domain";
import { lotAcquisitionBasis, lotLatentGain, lotMarketValue, heldShares } from "../engine/portfolio";
import type { ReportedLot } from "../fx/convert";
import type { FxRate } from "../fx/types";
import { formatDate } from "../util/format";
import Amount from "./Amount";

interface LotTableProps {
  lots: readonly Lot[];
  // The EUR view of each lot, by id: the figures come from it; the raw lot stays the source of ids and labels.
  reported: ReadonlyMap<string, ReportedLot>;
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

// The defaults applied to a lot at import (§5.4): one visible line per entry, never a tooltip-only carrier (ANTI_PATTERNS 27).
function LotHypotheses({ lot }: { lot: Lot }) {
  if (!lot.hypotheses || lot.hypotheses.length === 0) return null;
  return (
    <>
      {lot.hypotheses.map((entry) => (
        <p key={`${entry.field}|${entry.subject}`} className="m-0 mt-1 font-serif text-note italic text-ink-muted">
          {entry.kind === "propose" ? "proposée" : "hypothèse"}{entry.fiscal ? " fiscale" : ""} : {entry.notice}
        </p>
      ))}
    </>
  );
}

function typeOf(lot: Lot): string {
  if (lot.kind === "ESPP") return "ESPP";
  return lot.isQualified ? "RSU, qualifié" : "RSU, non qualifié";
}

// The rate behind a figure, with its date and value: the hypothesis stays visible (ANTI_PATTERNS #14).
function rateText(rate: FxRate): string {
  return `taux BCE du ${formatDate(rate.effectiveDate)} (${String(rate.rate).replace(".", ",")})`;
}

// Figures of one lot: the EUR view when converted, each with its raw basis and rate, else the raw amount with its
// status word. A pending or excluded lot never shows a converted figure (FX design §6, D4).
function figures(lot: Lot, view: ReportedLot | undefined): { value: ReactNode; gain: ReactNode } {
  const eur = view?.status === "converted" ? view.lot : null;
  if (eur !== null && eur !== undefined) {
    if (lot.currency === "EUR") {
      return { value: <Amount value={lotMarketValue(eur)} unit="€" />, gain: <Amount value={lotLatentGain(eur)} unit="€" /> };
    }
    // The value uses today's rate; the acquisition basis uses the rate of the acquisition date (two figures, two rates).
    const acquisitionDate = lot.kind === "RSU" ? lot.vestDate : lot.purchaseDate;
    const rates = view?.original?.fx ?? [];
    const acquisitionRate = rates.find((rate) => rate.requestedDate === acquisitionDate);
    const dayRate = rates.find((rate) => rate.requestedDate !== acquisitionDate) ?? acquisitionRate;
    const valueOrigin = dayRate === undefined ? null : (
      <p className="m-0 mt-1 font-serif text-note italic text-ink-muted">
        <Amount value={lotMarketValue(lot)} unit={lot.currency} /> au {rateText(dayRate)}
      </p>
    );
    const gainOrigin = acquisitionRate === undefined ? null : (
      <p className="m-0 mt-1 font-serif text-note italic text-ink-muted">
        base d’acquisition par action : <Amount value={lotAcquisitionBasis(lot)} unit={lot.currency} /> au {rateText(acquisitionRate)}
      </p>
    );
    return {
      value: <><Amount value={lotMarketValue(eur)} unit="€" />{valueOrigin}</>,
      gain: <><Amount value={lotLatentGain(eur)} unit="€" />{gainOrigin}</>,
    };
  }
  const status = view?.status === "pending" ? "conversion en attente" : `exclu : ${view?.reason ?? "taux indisponible"}`;
  return {
    value: <><Amount value={lotMarketValue(lot)} unit={lot.currency} /><p className="m-0 mt-1 font-serif text-note italic text-ink-muted">{status}</p></>,
    gain: <Amount value={lotLatentGain(lot)} unit={lot.currency} />,
  };
}

export default function LotTable({ lots, reported, onEdit, onRemove, importedIds }: LotTableProps) {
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
          {lots.map((lot) => {
            const shown = figures(lot, reported.get(lot.id));
            return (
            <tr key={lot.id}>
              <td className={CELL}>
                <p className="m-0 font-serif text-table text-ink">{lot.label}</p>
                <p className="m-0 font-serif text-note italic text-ink-muted">
                  {typeOf(lot)}
                  {lot.currency !== "EUR" && `, ${lot.currency}`}
                </p>
                <LotHypotheses lot={lot} />
              </td>
              <td className={`${CELL} font-sans text-label font-semibold tracking-[0.12em] uppercase text-ink`}>
                {statusOf(lot)}
              </td>
              <td className={`${CELL} ${NUM}`}><Amount value={heldShares(lot)} /></td>
              <td className={`${CELL} ${NUM}`}>{shown.value}</td>
              <td className={`${CELL} ${NUM}`}>{shown.gain}</td>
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
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
