import type { ReactNode } from "react";
import type { EtradeImportResult, ParsedEsppLot, ParsedRsuLot } from "../../io/etrade";
import { assembleEtradeImport, esppLotId, nonSimulableLots, rsuLotId, type AssembledLot } from "../../io/assemble";
import type { HypothesisField, Lot, RsuLot } from "../../types/domain";
import { RULES } from "../../data/defaults";
import { useFxRates } from "../../hooks/useFxRates";
import type { FxStore } from "../../fx/store";
import Amount from "../Amount";
import TrackedCell from "./TrackedCell";
import UsdFigure, { RAW_PROPOSAL_NOTICE, UsdProposal } from "./UsdFigure";
import { VEST_PROPOSAL_NOTICE } from "../../io/hypotheses";
import { importPairs } from "./importFx";

interface LotsTableProps {
  result: EtradeImportResult;
  fx: FxStore;
}

const HEAD = "border-b border-hair pb-2 text-left font-sans text-label font-semibold tracking-[0.12em] uppercase text-ink-muted";
const CELL = "border-b border-hair py-3.5 align-top font-serif text-table text-ink";
const NUM = "tabular text-right";
const NOTE = "mt-1 font-serif text-note italic text-ink-muted";

// The assembled value of a field the mapper left empty, with its kind: the read view shows it with its badge (N11).
function effectiveOf<T>(entry: AssembledLot | undefined, field: HypothesisField, read: (lot: Lot) => T): { value: T; kind: "propose" | "hypothese" } | undefined {
  const hypothesis = entry?.hypotheses.find((item) => item.field === field);
  if (entry === undefined || hypothesis === undefined) return undefined;
  return { value: read(entry.lot), kind: hypothesis.kind };
}

function rsuRow(lot: ParsedRsuLot, fx: FxStore, entry: AssembledLot | undefined) {
  return (
    <tr key={`${lot.grantNumber}:${lot.vestDate}`}>
      <td className={CELL}>
        {lot.grantNumber}
        <p className={NOTE}>RSU, acquisition {lot.vestDate}</p>
      </td>
      <td className={`${CELL} ${NUM}`}>{lot.shares}</td>
      <td className={`${CELL} ${NUM}`}>{lot.soldBeforeHorizon}</td>
      <td className={`${CELL} ${NUM}`}><TrackedCell field={lot.vestPricePerShare} effective={effectiveOf(entry, "vestPricePerShare", (value) => (value as RsuLot).vestPricePerShare)} formatProposal={(value) => <UsdProposal value={value} notice={VEST_PROPOSAL_NOTICE} />} format={(value) => <UsdFigure value={value} date={lot.vestDate} fx={fx} />} /></td>
      <td className={CELL}><TrackedCell field={lot.sellableFromDate} effective={effectiveOf(entry, "availableFromDate", (value) => value.availableFromDate)} format={(value) => <Amount iso={value} />} /></td>
      <td className={`${CELL} ${NUM}`}><TrackedCell field={lot.currentPricePerShare} formatProposal={(value) => <UsdProposal value={value} notice={RAW_PROPOSAL_NOTICE} />} format={(value) => <UsdFigure value={value} date={fx.todayIso} fx={fx} />} /></td>
    </tr>
  );
}

function esppRow(lot: ParsedEsppLot, fx: FxStore, entry: AssembledLot | undefined) {
  return (
    <tr key={lot.purchaseDate}>
      <td className={CELL}>
        ESPP
        <p className={NOTE}>achat {lot.purchaseDate}</p>
      </td>
      <td className={`${CELL} ${NUM}`}>{lot.shares}</td>
      <td className={`${CELL} ${NUM}`}>{lot.soldBeforeHorizon}</td>
      <td className={`${CELL} ${NUM}`}><TrackedCell field={lot.marketValueAtPurchasePerShare} formatProposal={(value) => <UsdProposal value={value} notice={RAW_PROPOSAL_NOTICE} />} format={(value) => <UsdFigure value={value} date={lot.purchaseDate} fx={fx} />} /></td>
      <td className={CELL}><TrackedCell field={lot.sellableFromDate} effective={effectiveOf(entry, "availableFromDate", (value) => value.availableFromDate)} format={(value) => <Amount iso={value} />} /></td>
      <td className={CELL}>—</td>
    </tr>
  );
}

// Parsed lots (§7.4 step 4). Every imported lot is USD (Q5): flagged, and not simulable until converted (B6).
export default function LotsTable({ result, fx }: LotsTableProps) {
  useFxRates(fx, importPairs(result, fx.todayIso), { basis: fx.basis });
  const assembled = assembleEtradeImport(result, {}, RULES);
  const byId = new Map(assembled.lots.map((entry) => [entry.lot.id, entry]));
  const refused = new Set(nonSimulableLots(assembled.lots.map((entry) => entry.lot)));
  const rows: ReactNode[] = [
    ...result.rsuLots.map((lot) => rsuRow(lot, fx, byId.get(rsuLotId(lot)))),
    ...result.esppLots.map((lot) => esppRow(lot, fx, byId.get(esppLotId(lot)))),
  ];
  return (
    <div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={HEAD}>Lot</th>
            <th className={`${HEAD} text-right`}>Quantité</th>
            <th className={`${HEAD} text-right`}>Vendues avant horizon</th>
            <th className={HEAD}>Prix de référence</th>
            <th className={HEAD}>Disponible à partir du</th>
            <th className={`${HEAD} text-right`}>Cours actuel</th>
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
      {refused.size > 0 && (
        <p className="mt-3 font-serif text-note italic text-ink">
          Devise USD : non simulable tant que non convertie au dossier ; les montants affichés sont convertis en EUR à l’affichage (une proposition reste en USD), le lot ajouté garde sa devise ; simulation non branchée. Lots concernés : {[...refused].join(", ")}.
        </p>
      )}
      <p className="mt-3 font-serif text-note italic text-ink-muted">
        Devise USD sur tous les lots importés (Q5); <Amount value={result.rsuLots.length + result.esppLots.length} /> lot(s).
      </p>
    </div>
  );
}
