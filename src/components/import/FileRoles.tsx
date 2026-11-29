import { VIEW_LABEL, XLSX_ERROR_LABEL, type IngestedFile, type Roles } from "../../io/importInput";
import type { FileRecognition, ViewSlot } from "../../io/recognise";

const SLOTS = Object.keys(VIEW_LABEL) as ViewSlot[];
const SELECT = "mt-1 w-full border-0 border-b border-ink bg-transparent px-0 py-1.5 font-serif text-table text-ink";
const LABEL = "block font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";

interface FileRolesProps {
  files: IngestedFile[];
  recognitions: Map<number, FileRecognition>;
  roles: Roles;
  onRole: (id: number, slot: ViewSlot | null) => void;
}

// Status as words (no colour alone): recognised slots, unknown files, read errors.
function statusOf(file: IngestedFile, recognition: FileRecognition | undefined): string {
  if (file.error !== undefined) return `Lecture impossible : ${XLSX_ERROR_LABEL[file.error.kind] ?? "erreur de lecture"} (${file.error.path})`;
  if (recognition?.dropped === "subset-of-expanded") return "Écarté : sous-ensemble d'une vue étendue, jamais lu.";
  if (recognition === undefined || recognition.candidates.length === 0) return "Format non reconnu : choisissez la vue.";
  return `Reconnu : ${recognition.candidates.map((slot) => VIEW_LABEL[slot]).join(" ou ")}`;
}

export default function FileRoles({ files, recognitions, roles, onRole }: FileRolesProps) {
  if (files.length === 0) return null;
  return (
    <ul className="mt-6 divide-y divide-hair border-t border-hair">
      {files.map((file) => (
        <li key={file.id} className="grid grid-cols-1 gap-2 py-4 md:grid-cols-[1fr_1fr]">
          <div>
            <p className="font-serif text-table text-ink">{file.name}</p>
            <p className="font-serif text-note italic text-ink-muted">{statusOf(file, recognitions.get(file.id))}</p>
          </div>
          {file.workbook !== undefined && (
            <label className={LABEL}>
              Vue
              <select className={SELECT} value={roles[file.id] ?? ""} onChange={(event) => onRole(file.id, event.target.value === "" ? null : (event.target.value as ViewSlot))}>
                <option value="">Non attribué</option>
                {SLOTS.map((slot) => <option key={slot} value={slot}>{VIEW_LABEL[slot]}</option>)}
              </select>
            </label>
          )}
        </li>
      ))}
    </ul>
  );
}
