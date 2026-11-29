import { columnLetter, normalizeHeader, type SheetRecognition } from "../../io/recognise";
import { overrideKey } from "../../io/importInput";

interface HeaderMappingProps {
  sheet: SheetRecognition;
  overrides: Record<string, string>;
  onOverride: (key: string, column: string) => void;
}

const HEAD = "border-b border-hair pb-2 text-left font-sans text-label font-semibold tracking-[0.12em] uppercase text-ink-muted";
const CELL = "border-b border-hair py-2 align-top font-serif text-note text-ink";
const SELECT = "border-0 border-b border-ink bg-transparent font-serif text-note text-ink";

// Header mapping of one sheet (§7.4 step 2): header, column letter, status. A duplicated header is an ambiguous
// header (M3): the user picks its column, which is written to the override record keyed by the sheet signature.
export default function HeaderMapping({ sheet, overrides, onOverride }: HeaderMappingProps) {
  if (sheet.signature === null) return null;
  const names = sheet.headers.map(normalizeHeader);
  return (
    <table className="mt-3 w-full border-collapse">
      <thead>
        <tr>
          <th className={HEAD}>En-tête</th>
          <th className={HEAD}>Colonne</th>
          <th className={HEAD}>Statut</th>
        </tr>
      </thead>
      <tbody>
        {sheet.headers.map((header, index) => {
          const name = names[index];
          if (name === "") return null;
          const duplicates = names.map((other, column) => (other === name ? column : -1)).filter((column) => column >= 0);
          const key = overrideKey(sheet.signature ?? "", name);
          if (duplicates[0] !== index) {
            return (
              <tr key={index}>
                <td className={CELL}>{header}</td>
                <td className={`${CELL} tabular`}>{columnLetter(index)}</td>
                <td className={CELL}>doublon, voir la première occurrence</td>
              </tr>
            );
          }
          return (
            <tr key={index}>
              <td className={CELL}>{header}</td>
              <td className={`${CELL} tabular`}>{columnLetter(index)}</td>
              <td className={CELL}>
                {duplicates.length > 1 ? (
                  <label>
                    doublon, colonne à retenir :{" "}
                    <select className={SELECT} value={overrides[key] ?? ""} onChange={(event) => onOverride(key, event.target.value)}>
                      <option value="">Choisir</option>
                      {duplicates.map((column) => <option key={column} value={columnLetter(column)}>{columnLetter(column)}</option>)}
                    </select>
                  </label>
                ) : (
                  "lu"
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
