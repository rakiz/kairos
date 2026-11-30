// RULE-DEVIATION: R4 - the EtradeImportView function is ~87 lines (lines 43-129): the pipeline state and its wiring stay in
// one place; every rendered block is a sub-component of this folder.
import { useMemo, useRef, useState, type ReactNode } from "react";
import { mapEtradeWorkbooks, holdingIdentities, type EtradeImportResult } from "../../io/etrade";
import {
  admitFiles, admittedFiles, inputFrom, PRIVACY_NOTICE, recognitionsOf, rolesOf, todayIso,
  type Field, type FieldEntry, type IngestedFile,
} from "../../io/importInput";
import type { ImportSummary } from "../../io/completion";
import { isIsoDate } from "../../util/guards";
import ImportField from "./ImportField";
import CasTypeButton from "./CasTypeButton";
import ImportReport from "./ImportReport";
import SnapshotSelector from "./SnapshotSelector";
import ReadFieldsZone from "./ReadFieldsZone";
import type { FxStore } from "../../fx/store";
import { DEMO_LOTS } from "../../data/demo";

export interface CompletionState {
  result: EtradeImportResult;
  horizonDate: string;
  // Clears the import session (files, overrides, snapshot). Called after a successful commit.
  reset: () => void;
  // Shows the count-only summary of a committed import above the view.
  report: (summary: ImportSummary) => void;
}

interface EtradeImportViewProps {
  // The App's FX store: the preview converts its displayed USD cells with it (the day is fx.todayIso).
  fx: FxStore;
  // Mount point of part B (completion form and commit gate, §7.4 steps 7-8). Receives the mapper result.
  completionSlot?: (state: CompletionState) => ReactNode;
  // The « cas type » action: the dossier's lot count and the demo loader of the App's portfolio.
  demo?: { lotCount: number; loadDemo: () => void };
}

const KICKER = "font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";
const INPUT = "mt-1 border-0 border-b border-ink bg-transparent px-0 py-1.5 font-serif text-table text-ink tabular";

// Import pipeline (§7.4 steps 1-6): each field takes its files, every file is admitted or rejected by its field's gate,
// the admitted files are mapped by the pure mapper and reported. The mapper runs on every change; nothing is committed here.
export default function EtradeImportView({ fx, completionSlot, demo }: EtradeImportViewProps) {
  const [entries, setEntries] = useState<FieldEntry[]>([]);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [chosenSnapshot, setChosenSnapshot] = useState("");
  const [horizonDate, setHorizonDate] = useState(() => todayIso());
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [demoLoaded, setDemoLoaded] = useState(false);
  const nextId = useRef(1);

  const admitted = useMemo(() => admittedFiles(entries), [entries]);
  const roles = rolesOf(entries);
  const recognitions = useMemo(() => recognitionsOf(admitted), [admitted]);
  const identities = holdingIdentities(inputFrom(admitted, roles, overrides, "", horizonDate));
  const snapshot = identities.includes(chosenSnapshot) ? chosenSnapshot : (identities[0] ?? "");
  const input = inputFrom(admitted, roles, overrides, snapshot, horizonDate);
  const ready = input.gl !== undefined && input.benefit !== undefined && isIsoDate(horizonDate);
  const result = ready ? mapEtradeWorkbooks(input) : null;

  function addFiles(field: Field, incoming: Omit<IngestedFile, "id">[]) {
    const withIds = incoming.map((entry) => {
      const id = nextId.current;
      nextId.current += 1;
      return { ...entry, id };
    });
    setEntries((previous) => admitFiles(previous, field, withIds));
  }

  function loadCasType() {
    demo?.loadDemo();
    setDemoLoaded(true);
  }

  function setOverride(key: string, column: string) {
    setOverrides((previous) => ({ ...previous, [key]: column }));
  }

  function reset() {
    setEntries([]);
    setOverrides({});
    setChosenSnapshot("");
  }

  return (
    <section aria-label="Import E*TRADE" className="space-y-2">
      <p className={KICKER}>Import E*TRADE</p>
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <p className="m-0 font-serif text-deck italic text-ink">Importez vos exports E*TRADE réels, ou chargez le cas type pour essayer l'outil sur des données fictives.</p>
        {demo !== undefined && <CasTypeButton lotCount={demo.lotCount} loadDemo={loadCasType} />}
      </div>
      {demoLoaded && (
        <p role="status" className="m-0 font-serif text-note text-ink">
          Cas type chargé — {DEMO_LOTS.length} lots. Consultez l'onglet Diagnostic.
        </p>
      )}
      <p className="font-serif text-note text-ink-muted">{PRIVACY_NOTICE}</p>
      {summary !== null && (
        <p role="status" className="m-0 font-serif text-note text-ink">
          Import ajouté : {summary.rsuLots} lot(s) RSU, {summary.esppLots} lot(s) ESPP, {summary.sales} vente(s) après horizon, {summary.realizedYears} année(s) de plus-values
          {summary.skippedYears > 0 ? `, ${summary.skippedYears} année(s) non reprise(s)` : ""}
          {summary.droppedLines > 0 ? `, ${summary.droppedLines} ligne(s) rejetée(s) ou en conflit` : ""}
          {summary.skippedLotIds.length > 0 ? `, ${summary.skippedLotIds.length} lot(s) ignoré(s), identifiant déjà présent : ${summary.skippedLotIds.join(", ")}` : ""}.
        </p>
      )}
      <ImportField field="gl" required entries={entries.filter((entry) => entry.field === "gl")} roles={roles} onRead={(files) => addFiles("gl", files)} />
      <ImportField field="benefit" required entries={entries.filter((entry) => entry.field === "benefit")} roles={roles} onRead={(files) => addFiles("benefit", files)} />
      <ImportField field="snapshot" required={false} entries={entries.filter((entry) => entry.field === "snapshot")} roles={roles} onRead={(files) => addFiles("snapshot", files)} />
      <label className={`${KICKER} mt-6 block`}>
        Date d'horizon
        <input type="date" className={INPUT} value={horizonDate} onChange={(event) => setHorizonDate(event.target.value)} />
      </label>
      <p className="m-0 font-serif text-note italic text-ink-muted">Date d'horizon : les ventes antérieures sont des ventes passées (plus-values figées) ; à partir de cette date, elles sont simulées (prix requis). Par défaut : aujourd'hui.</p>
      {!ready && <p className="mt-4 font-serif text-note italic text-ink-muted">Ajoutez au moins le G&L étendu et l'historique des avantages pour produire le rapport.</p>}
      {result !== null && (
        <>
          <ImportReport files={admitted} recognitions={recognitions} roles={roles} overrides={overrides} onOverride={setOverride} />
          <SnapshotSelector identities={identities} chosen={snapshot} conflicts={result.conflicts} onChoose={setChosenSnapshot} />
          <div className="mt-8">
            <ReadFieldsZone result={result} fx={fx} />
          </div>
          <div data-slot="completion" className="mt-8">
            {completionSlot !== undefined ? completionSlot({ result, horizonDate, reset, report: setSummary }) : null}
          </div>
        </>
      )}
    </section>
  );
}
