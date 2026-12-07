import { useEffect, useState, type ReactNode } from "react";
import { parseDecimal } from "../../util/format";

export const INPUT = "mt-1 w-full border-0 border-b border-ink bg-transparent px-0 py-1.5 font-serif text-table text-ink tabular";
export const LABEL = "block font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";
export const KICKER = "font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";
export const NOTE = "mt-1 mb-0 font-serif text-note italic text-ink-muted";

interface NumberEntryProps {
  label: string;
  value: number | undefined;
  // Undefined = the entry is cleared; text that is not a number is kept on screen with its error, never coerced.
  onChange: (value: number | undefined) => void;
  unit?: string;
  // Zone links target this id once the field lives in a collapsed disclosure.
  id?: string;
}

// Decimal comma and point accepted (UX §8); the error is shown under the field, the value is never coerced.
// Validation is on BLUR (UX_PRINCIPLES.md:60): no error mid-typing on first entry, it appears when the field loses
// focus with an invalid value and clears on the next correction (the flag resets on each keystroke).
export function NumberEntry({ label, value, onChange, unit, id }: NumberEntryProps) {
  const [text, setText] = useStateText(value);
  const [blurred, setBlurred] = useState(false);
  const invalid = blurred && text.trim() !== "" && parseDecimal(text) === null;
  return (
    <label className="block">
      <span className={LABEL}>{label}{unit !== undefined && ` (${unit})`}</span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        className={INPUT}
        value={text}
        onBlur={() => setBlurred(true)}
        onChange={(event) => {
          setText(event.target.value);
          setBlurred(false);
          const parsed = parseDecimal(event.target.value);
          onChange(event.target.value.trim() === "" ? undefined : (parsed ?? undefined));
        }}
      />
      {invalid && <span role="alert" className="mt-1 block font-serif text-note text-ink">Erreur : valeur attendue en nombre.</span>}
    </label>
  );
}

export function TextEntry({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <input type="text" className={INPUT} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

// An explicit acknowledgement: a checkbox with its sentence, never a pre-ticked default.
export function Acknowledge({ label, checked, onChange, id }: { label: string; checked: boolean; onChange: (checked: boolean) => void; id?: string }) {
  return (
    <label className="flex items-baseline gap-3 font-serif text-note text-ink">
      <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

// The text of a number field follows its value only when the value changes from outside (a proposal accepted).
function useStateText(value: number | undefined): [string, (text: string) => void] {
  const [text, setText] = useState(value === undefined ? "" : String(value).replace(".", ","));
  useEffect(() => {
    if (value === undefined && text.trim() !== "" && parseDecimal(text) === null) return;
    if (value === undefined) setText("");
    else if (parseDecimal(text) !== value) setText(String(value).replace(".", ","));
  }, [value]);
  return [text, setText];
}

// A closed zone of the completion (design-import-completion-ux §6.2): a disclosure with a count badge. Never open by default.
export function Zone({ id, title, count, children }: { id: string; title: string; count?: number; children: ReactNode }) {
  return (
    <details id={id} className="border-t border-hair pt-4">
      <summary className="cursor-pointer font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink-muted">
        {title}
        {count !== undefined && <span className="ml-2 tabular text-ink">({count})</span>}
      </summary>
      <div className="mt-4 space-y-4">{children}</div>
    </details>
  );
}
