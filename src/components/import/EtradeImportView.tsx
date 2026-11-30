// RULE-DEVIATION: R4 - the EtradeImportView function is ~77 lines (lines 38-114, the pipeline state and its wiring stay in one place; every
// rendered block is a sub-component of this folder.
import { useMemo, useRef, useState, type ReactNode } from "react";
import { mapEtradeWorkbooks, holdingIdentities, type EtradeImportResult } from "../../io/etrade";
import { defaultRoles, inputFrom, recognitionsOf, todayIso, type IngestedFile, type Roles } from "../../io/importInput";
import type { ImportSummary } from "../../io/completion";
import { isIsoDate } from "../../util/guards";
import type { ViewSlot } from "../../io/recognise";
import FileIngest from "./FileIngest";
import FileRoles from "./FileRoles";
import ImportReport from "./ImportReport";
import SnapshotSelector from "./SnapshotSelector";
import LotsTable from "./LotsTable";
import ChecksReport from "./ChecksReport";
import type { FxStore } from "../../fx/store";

export interface CompletionState {
  result: EtradeImportResult;
  horizonDate: string;
  // Clears the import session (files, roles, overrides, snapshot). Called after a successful commit.
  reset: () => void;
  // Shows the count-only summary of a committed import above the view.
  report: (summary: ImportSummary) => void;
}

interface EtradeImportViewProps {
  // The App's FX store: the preview converts its displayed USD cells with it (the day is fx.todayIso).
  fx: FxStore;
  // Mount point of part B (completion form and commit gate, §7.4 steps 7-8). Receives the mapper result.
  completionSlot?: (state: CompletionState) => ReactNode;
}

const KICKER = "font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";
const INPUT = "mt-1 border-0 border-b border-ink bg-transparent px-0 py-1.5 font-serif text-table text-ink tabular";

// Import pipeline (§7.4 steps 1-6): files are read in the browser, recognised by header signature, mapped by the
// pure mapper, and reported. The mapper runs on every change; nothing is committed here (part B).
export default function EtradeImportView({ fx, completionSlot }: EtradeImportViewProps) {
  const [files, setFiles] = useState<IngestedFile[]>([]);
  const [manualRoles, setManualRoles] = useState<Record<number, ViewSlot | null>>({});
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [chosenSnapshot, setChosenSnapshot] = useState("");
  const [horizonDate, setHorizonDate] = useState(() => todayIso());
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const nextId = useRef(1);

  const recognitions = useMemo(() => recognitionsOf(files), [files]);
  const roles: Roles = { ...defaultRoles(files), ...manualRoles };
  const identities = holdingIdentities(inputFrom(files, roles, overrides, "", horizonDate));
  const snapshot = identities.includes(chosenSnapshot) ? chosenSnapshot : (identities[0] ?? "");
  const input = inputFrom(files, roles, overrides, snapshot, horizonDate);
  const ready = input.gl !== undefined && input.benefit !== undefined && isIsoDate(horizonDate);
  const result = ready ? mapEtradeWorkbooks(input) : null;

  function addFiles(entries: Omit<IngestedFile, "id">[]) {
    setFiles((previous) => [
      ...previous,
      ...entries.map((entry) => {
        const id = nextId.current;
        nextId.current += 1;
        return { ...entry, id };
      }),
    ]);
  }

  function setRole(id: number, slot: ViewSlot | null) {
    setManualRoles((previous) => ({ ...previous, [id]: slot }));
  }

  function setOverride(key: string, column: string) {
    setOverrides((previous) => ({ ...previous, [key]: column }));
  }

  function reset() {
    setFiles([]);
    setManualRoles({});
    setOverrides({});
    setChosenSnapshot("");
  }

  return (
    <section aria-label="Import E*TRADE" className="space-y-2">
      <p className={KICKER}>Import E*TRADE</p>
      {summary !== null && (
        <p role="status" className="m-0 font-serif text-note text-ink">
          Import ajouté : {summary.rsuLots} lot(s) RSU, {summary.esppLots} lot(s) ESPP, {summary.sales} vente(s) après horizon, {summary.realizedYears} année(s) de plus-values
          {summary.skippedYears > 0 ? `, ${summary.skippedYears} année(s) non reprise(s)` : ""}
          {summary.skippedLotIds.length > 0 ? `, ${summary.skippedLotIds.length} lot(s) ignoré(s), identifiant déjà présent : ${summary.skippedLotIds.join(", ")}` : ""}.
        </p>
      )}
      <FileIngest onRead={addFiles} />
      <FileRoles files={files} recognitions={recognitions} roles={roles} onRole={setRole} />
      <label className={`${KICKER} mt-6 block`}>
        Date d'horizon
        <input type="date" className={INPUT} value={horizonDate} onChange={(event) => setHorizonDate(event.target.value)} />
      </label>
      {!ready && <p className="mt-4 font-serif text-note italic text-ink-muted">Attribuez au moins le G&L étendu et l'historique des avantages pour produire le rapport.</p>}
      {result !== null && (
        <>
          <ImportReport files={files} recognitions={recognitions} roles={roles} overrides={overrides} onOverride={setOverride} />
          <SnapshotSelector identities={identities} chosen={snapshot} conflicts={result.conflicts} onChoose={setChosenSnapshot} />
          <div className="mt-8 border-t border-ink pt-4">
            <p className={KICKER}>Lots importés</p>
            <LotsTable result={result} fx={fx} />
          </div>
          <ChecksReport result={result} />
          <div data-slot="completion" className="mt-8">
            {completionSlot !== undefined ? completionSlot({ result, horizonDate, reset, report: setSummary }) : null}
          </div>
        </>
      )}
    </section>
  );
}
