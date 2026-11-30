import type { ReactNode } from "react";
import type { Tracked } from "../../io/etrade";
import { DERIVED_STATUSES, STATUS_LABEL } from "../../io/importInput";

interface TrackedCellProps<T> {
  field: Tracked<T>;
  format: (value: T) => ReactNode;
  // Formats the proposal of a manual-required cell; defaults to `format`. A proposal is not a data value.
  formatProposal?: (value: T) => ReactNode;
  // The ASSEMBLED value of a field the mapper left empty (a default or an applied proposal), with its kind. It is shown
  // with its badge; the mapper's own Tracked value is never overwritten (design-import-completion-ux §7.3, N11).
  effective?: { value: T; kind: "propose" | "hypothese" };
}

const MARK = "ml-2 font-sans text-label uppercase tracking-[0.12em] text-ink-muted";
const SOURCE = "absolute left-0 top-full z-10 mt-1 hidden w-max max-w-xs bg-paper px-2 py-1 font-serif text-note italic text-ink group-focus-within:block";

// One field of a parsed lot (§7.4 step 4). imported: no mark. derived: marked, source revealed on focus.
// manual-required: an empty cell with its proposal, if any, unless an assembled `effective` value stands in for it.
// manual-optional: an empty, distinct cell.
export default function TrackedCell<T>({ field, format, formatProposal, effective }: TrackedCellProps<T>) {
  if (field.value === null) {
    if (effective !== undefined) {
      return (
        <span tabIndex={0} className="group relative inline-block">
          {(effective.kind === "propose" ? (formatProposal ?? format) : format)(effective.value)}
          <span className={MARK}>{effective.kind === "propose" ? "proposé" : "hypothèse"}</span>
        </span>
      );
    }
    if (field.status === "manual-required") {
      return (
        <span className="font-serif italic text-ink">
          à saisir
          {field.proposal !== null && <span className="ml-2 text-ink-muted">proposition : {(formatProposal ?? format)(field.proposal)}</span>}
        </span>
      );
    }
    if (field.status === "manual-optional") return <span className="font-serif italic text-ink-muted">facultatif</span>;
    return <span className="text-ink-muted">—</span>;
  }
  const derived = DERIVED_STATUSES.includes(field.status);
  return (
    <span tabIndex={derived ? 0 : undefined} className="group relative inline-block">
      {format(field.value)}
      {derived && <span className={MARK}>{STATUS_LABEL[field.status]}</span>}
      {derived && <span className={SOURCE}>Source : {field.source}</span>}
    </span>
  );
}
