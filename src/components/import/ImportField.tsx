import type { FieldEntry, Field, Roles } from "../../io/importInput";
import { entryStatus, FIELD_HINT, FIELD_LABEL } from "../../io/importInput";
import type { IngestedFile } from "../../io/importInput";
import FileIngest from "./FileIngest";

interface ImportFieldProps {
  field: Field;
  required: boolean;
  // The entries of this field only (admitted and rejected), in arrival order.
  entries: FieldEntry[];
  roles: Roles;
  onRead: (files: Omit<IngestedFile, "id">[]) => void;
}

const KICKER = "font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";

// One import field: its title, a drop target and the status of each file it received (status as words, never colour alone).
export default function ImportField({ field, required, entries, roles, onRead }: ImportFieldProps) {
  return (
    <div className="mt-6">
      <p className={KICKER}>{FIELD_LABEL[field]} · {required ? "obligatoire" : "facultatif"}</p>
      <p className="font-serif text-note italic text-ink-muted">{FIELD_HINT[field]}</p>
      <FileIngest label={`Champ ${FIELD_LABEL[field]}`} multiple={field === "snapshot"} onRead={onRead} />
      {entries.length > 0 && (
        <ul className="mt-2 divide-y divide-hair border-t border-hair">
          {entries.map((entry) => (
            <li key={entry.file.id} className="py-2">
              <p className="font-serif text-table text-ink">{entry.file.name}</p>
              <p className="font-serif text-note italic text-ink-muted">{entryStatus(entry, roles)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
