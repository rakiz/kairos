// RULE-DEVIATION: R4 - the EtradeImportView function is ~87 lines (lines 76-162): the pipeline state and its wiring stay in
// one place; every rendered block is a sub-component of this folder.
import { useMemo, useRef, useState, type ReactNode } from "react";
import { mapEtradeWorkbooks, holdingIdentities, type EtradeImportResult } from "../../io/etrade";
import {
  admitFiles, admittedFiles, PRIVACY_NOTICE, recognitionsOf, rolesOf, todayIso, withProposals,
  type Field, type FieldEntry, type IngestedFile, type Roles,
} from "../../io/importInput";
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
const TOGGLE = "border-b border-ink pb-px font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink";

interface FileDropsProps {
  entries: FieldEntry[];
  roles: Roles;
  count: number;
  canCollapse: boolean;
  collapsed: boolean;
  onToggle: () => void;
  onRead: (field: Field, files: Omit<IngestedFile, "id">[]) => void;
}

// Z1 (rev 2.1 §3 A): once both required files are admitted, only the three drops fold away; the toggle re-opens them.
function FileDrops({ entries, roles, count, canCollapse, collapsed, onToggle, onRead }: FileDropsProps) {
  // The drops stay mounted while collapsed: an in-flight file read must still reach the pipeline when it settles.
  const drops = (
    <>
      <ImportField field="gl" required entries={entries.filter((entry) => entry.field === "gl")} roles={roles} onRead={(files) => onRead("gl", files)} />
      <ImportField field="benefit" required entries={entries.filter((entry) => entry.field === "benefit")} roles={roles} onRead={(files) => onRead("benefit", files)} />
      <ImportField field="snapshot" required={false} entries={entries.filter((entry) => entry.field === "snapshot")} roles={roles} onRead={(files) => onRead("snapshot", files)} />
    </>
  );
  return (
    <>
      <div hidden={!collapsed} className="flex flex-wrap items-baseline gap-4">
        {collapsed && (
          <>
            <p className="m-0 font-serif text-note text-ink">{`Fichiers : ${count} reconnus.`}</p>
            <button type="button" aria-expanded={false} className={TOGGLE} onClick={onToggle}>Modifier les fichiers</button>
          </>
        )}
      </div>
      <div hidden={collapsed}>{drops}</div>
      {canCollapse && !collapsed && <button type="button" aria-expanded className={TOGGLE} onClick={onToggle}>Modifier les fichiers</button>}
    </>
  );
}

// Import pipeline (§7.4 steps 1-6): each field takes its files, every file is admitted or rejected by its field's gate,
// the admitted files are mapped by the pure mapper and reported. The mapper runs on every change; nothing is committed here.
export default function EtradeImportView({ fx, completionSlot, demo }: EtradeImportViewProps) {
  const [entries, setEntries] = useState<FieldEntry[]>([]);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [chosenSnapshot, setChosenSnapshot] = useState("");
  const [horizonDate, setHorizonDate] = useState(() => todayIso());
  const [demoLoaded, setDemoLoaded] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const nextId = useRef(1);
  const admitted = useMemo(() => admittedFiles(entries), [entries]);
  const bothAdmitted = entries.some((entry) => entry.field === "gl" && entry.reject === null) && entries.some((entry) => entry.field === "benefit" && entry.reject === null);
  const roles = rolesOf(entries);
  const recognitions = useMemo(() => recognitionsOf(admitted), [admitted]);
  // DEV-1: the header pass is memoised on files + horizon, never on overrides (§3 D).
  const { proposals } = useMemo(() => withProposals(admitted, roles, {}, "", horizonDate), [admitted, horizonDate]);
  const identities = holdingIdentities(withProposals(admitted, roles, overrides, "", horizonDate, proposals).input);
  const snapshot = identities.includes(chosenSnapshot) ? chosenSnapshot : (identities[0] ?? "");
  const { input } = withProposals(admitted, roles, overrides, snapshot, horizonDate, proposals);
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
      <FileDrops
        entries={entries}
        roles={roles}
        count={admitted.length}
        canCollapse={bothAdmitted}
        collapsed={bothAdmitted && !filesOpen}
        onToggle={() => setFilesOpen((open) => !open)}
        onRead={addFiles}
      />
      <label className={`${KICKER} mt-6 block`}>
        Date d'horizon
        <input type="date" className={INPUT} value={horizonDate} onChange={(event) => setHorizonDate(event.target.value)} />
      </label>
      <p className="m-0 font-serif text-note italic text-ink-muted">Date d'horizon : les ventes antérieures sont des ventes passées (plus-values figées) ; à partir de cette date, elles sont simulées (prix requis). Par défaut : aujourd'hui.</p>
      {!ready && <p className="mt-4 font-serif text-note italic text-ink-muted">Ajoutez au moins le G&L étendu et l'historique des avantages pour produire le rapport.</p>}
      {result !== null && (
        <>
          <ImportReport files={admitted} recognitions={recognitions} roles={roles} overrides={overrides} proposals={proposals} onOverride={setOverride} />
          <SnapshotSelector identities={identities} chosen={snapshot} conflicts={result.conflicts} onChoose={setChosenSnapshot} />
          <div className="mt-8">
            <ReadFieldsZone result={result} fx={fx} />
          </div>
          <div data-slot="completion" className="mt-8">
            {completionSlot !== undefined ? completionSlot({ result, horizonDate, reset }) : null}
          </div>
        </>
      )}
    </section>
  );
}
