import type { ReactNode } from "react";
import type { EtradeImportResult, ParsedEsppLot, ParsedRsuLot } from "../../io/etrade";
import { assembleEtradeImport, nonSimulableLots } from "../../io/assemble";
import { RULES } from "../../data/defaults";
import { useFxRates } from "../../hooks/useFxRates";
import type { FxStore } from "../../fx/store";
import Amount from "../Amount";
import TrackedCell from "./TrackedCell";
import UsdFigure, { UsdProposal } from "./UsdFigure";
import { importPairs } from "./importFx";

interface LotsTableProps {
  result: EtradeImportResult;
  fx: FxStore;
}

const HEAD = "border-b border-hair pb-2 text-left font-sans text-label font-semibold tracking-[0.12em] uppercase text-ink-muted";
const CELL = "border-b border-hair py-3.5 align-top font-serif text-table text-ink";
const NUM = "tabular text-right";
const NOTE = "mt-1 font-serif text-note italic text-ink-muted";

function rsuRow(lot: ParsedRsuLot, fx: FxStore) {
  return (
    <tr key={`${lot.grantNumber}:${lot.vestDate}`}>
      <td className={CELL}>
        {lot.grantNumber}
        <p className={NOTE}>RSU, acquisition {lot.vestDate}</p>
      </td>
      <td className={`${CELL} ${NUM}`}>{lot.shares}</td>
      <td className={`${CELL} ${NUM}`}>{lot.soldBeforeHorizon}</td>
      <td className={`${CELL} ${NUM}`}><TrackedCell field={lot.vestPricePerShare} formatProposal={(value) => <UsdProposal value={value} />} format={(value) => <UsdFigure value={value} date={lot.vestDate} fx={fx} />} /></td>
      <td className={CELL}><TrackedCell field={lot.sellableFromDate} format={(value) => <Amount iso={value} />} /></td>
      <td className={`${CELL} ${NUM}`}><TrackedCell field={lot.currentPricePerShare} formatProposal={(value) => <UsdProposal value={value} />} format={(value) => <UsdFigure value={value} date={fx.todayIso} fx={fx} />} /></td>
    </tr>
  );
}

function esppRow(lot: ParsedEsppLot, fx: FxStore) {
  return (
    <tr key={lot.purchaseDate}>
      <td className={CELL}>
        ESPP
        <p className={NOTE}>achat {lot.purchaseDate}</p>
      </td>
      <td className={`${CELL} ${NUM}`}>{lot.shares}</td>
      <td className={`${CELL} ${NUM}`}>{lot.soldBeforeHorizon}</td>
      <td className={`${CELL} ${NUM}`}><TrackedCell field={lot.marketValueAtPurchasePerShare} formatProposal={(value) => <UsdProposal value={value} />} format={(value) => <UsdFigure value={value} date={lot.purchaseDate} fx={fx} />} /></td>
      <td className={CELL}><TrackedCell field={lot.sellableFromDate} format={(value) => <Amount iso={value} />} /></td>
      <td className={CELL}>—</td>
    </tr>
  );
}

// Parsed lots (§7.4 step 4). Every imported lot is USD (Q5): flagged, and not simulable until converted (B6).
export default function LotsTable({ result, fx }: LotsTableProps) {
  useFxRates(fx, importPairs(result, fx.todayIso), { basis: fx.basis });
  const refused = new Set(nonSimulableLots(assembleEtradeImport(result, {}, RULES).lots.map((entry) => entry.lot)));
  const rows: ReactNode[] = [...result.rsuLots.map((lot) => rsuRow(lot, fx)), ...result.esppLots.map((lot) => esppRow(lot, fx))];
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
          Devise USD : non simulable tant que non convertie au dossier ; la conversion FX se fait à l’ajout ; simulation non branchée. Lots concernés : {[...refused].join(", ")}.
        </p>
      )}
      <p className="mt-3 font-serif text-note italic text-ink-muted">
        Devise USD sur tous les lots importés (Q5); <Amount value={result.rsuLots.length + result.esppLots.length} /> lot(s).
      </p>
    </div>
  );
}
