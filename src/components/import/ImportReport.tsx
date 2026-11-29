import type { FileRecognition, ViewSlot } from "../../io/recognise";
import type { IngestedFile, Roles } from "../../io/importInput";
import { VIEW_LABEL } from "../../io/importInput";
import HeaderMapping from "./HeaderMapping";

interface ImportReportProps {
  files: IngestedFile[];
  recognitions: Map<number, FileRecognition>;
  roles: Roles;
  overrides: Record<string, string>;
  onOverride: (key: string, column: string) => void;
}

const SECTION = "mt-8 border-t border-ink pt-4";
const KICKER = "font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";

// Per-view read-only report (§7.4 step 2): sheets, row counts, record types, header mapping, dropped reasons.
export default function ImportReport({ files, recognitions, roles, overrides, onOverride }: ImportReportProps) {
  const assigned = files.filter((file) => file.workbook !== undefined && roles[file.id] !== null && roles[file.id] !== undefined);
  return (
    <div>
      {assigned.map((file) => {
        const slot = roles[file.id] as ViewSlot;
        const recognition = recognitions.get(file.id);
        return (
          <section key={file.id} className={SECTION}>
            <p className={KICKER}>{VIEW_LABEL[slot]}</p>
            <p className="font-serif text-table text-ink">{file.name}</p>
            {slot === "glCollapsed" && <p className="font-serif text-note italic text-ink-muted">Contrôle croisé uniquement : le G&L réduit n'est jamais lu.</p>}
            <ul className="mt-2 space-y-1">
              {(recognition?.sheets ?? []).map((sheet) => (
                <li key={sheet.sheet} className="font-serif text-note text-ink">
                  <span className="italic">{sheet.sheet}</span>, <span className="tabular">{sheet.rowCount}</span> lignes
                  {sheet.recordTypes.length > 0 && <>, types : {sheet.recordTypes.join(", ")}</>}
                  {sheet.headerRow === null && <>, en-tête absent</>}
                  <HeaderMapping sheet={sheet} overrides={overrides} onOverride={onOverride} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
