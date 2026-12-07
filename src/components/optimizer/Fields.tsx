import { useState, type ReactNode } from "react";
import { formatAmount, parseDecimal } from "../../util/format";

// Component-scoped type scale: the same token names as the sibling screen, not a shared import.
const SUB = "m-0 mb-3 font-sans text-label tracking-[0.12em] text-ink-muted uppercase";
const NOTE = "m-0 font-serif text-note italic text-ink-muted";
const FIELD_INPUT = "w-48 border-b border-ink bg-transparent font-serif text-table tabular outline-none";
const RESET = "border-0 bg-transparent p-0 font-sans text-label font-semibold tracking-[0.12em] text-ink underline uppercase cursor-pointer";

// A numeric input: the value is committed on blur; an unparseable value is an explicit error (DS §2.8).
export function NumberField({ id, label, value, fractionDigits = 0, note, clamp, onCommit }: {
  id: string;
  label: string;
  value: number;
  fractionDigits?: number;
  note: string;
  clamp: (value: number) => number;
  onCommit: (value: number) => void;
}) {
  const [invalid, setInvalid] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={SUB}>{label}</label>
      <input
        id={id}
        key={value}
        defaultValue={formatAmount(value, fractionDigits)}
        inputMode="decimal"
        className={FIELD_INPUT}
        onBlur={(event) => {
          const parsed = parseDecimal(event.currentTarget.value);
          setInvalid(parsed === null);
          if (parsed === null) return;
          const bounded = clamp(parsed);
          event.currentTarget.value = formatAmount(bounded, fractionDigits);
          onCommit(bounded);
        }}
      />
      {invalid && <p className="m-0 font-serif text-note text-ink">Erreur : nombre attendu.</p>}
      <p className={NOTE}>{note}</p>
    </div>
  );
}

// The absent-key convention (D15c): absent means the rules default; a present key is marked and resettable.
export function ModifiedNote({ modified, note, onReset }: { modified: boolean; note: string; onReset: () => void }) {
  return (
    <div className="flex flex-col gap-1">
      <p className={NOTE}>{modified ? `${note} · modifié` : note}</p>
      {modified && <button type="button" className={RESET} onClick={onReset}>Réinitialiser</button>}
    </div>
  );
}

// Folded solver hypotheses (D15c): closed by default, the same fold as the sibling screen.
export function AdvancedFold({ children }: { children: ReactNode }) {
  return (
    <details className="border-t border-hair pt-4">
      <summary className="cursor-pointer font-sans text-label font-semibold tracking-[0.14em] text-ink uppercase">
        Hypothèses avancées
      </summary>
      <div className="mt-4 grid grid-cols-2 gap-6">{children}</div>
    </details>
  );
}

// A strictly increasing step grid must contain 1 (§8.1); an invalid entry is an error, never coerced.
function parseSteps(text: string): number[] | null {
  const parts = text.split(/[;,\s]+/).filter((part) => part !== "");
  const values = parts.map(parseDecimal);
  if (values.length === 0 || values.some((value) => value === null)) return null;
  const steps = values as number[];
  if (steps.some((value) => value < 0)) return null;
  for (let i = 1; i < steps.length; i += 1) {
    if (steps[i] <= steps[i - 1]) return null;
  }
  return steps.includes(1) ? steps : null;
}

// The pace grid is a list of ratios, edited as text and validated at the boundary (R5).
export function NumberListField({ id, label, value, note, onCommit }: {
  id: string;
  label: string;
  value: readonly number[];
  note: string;
  onCommit: (value: number[]) => void;
}) {
  const [invalid, setInvalid] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={SUB}>{label}</label>
      <input
        id={id}
        key={value.join(",")}
        defaultValue={value.join(", ")}
        inputMode="decimal"
        className={FIELD_INPUT}
        onBlur={(event) => {
          const steps = parseSteps(event.currentTarget.value);
          setInvalid(steps === null);
          if (steps !== null) onCommit(steps);
        }}
      />
      {invalid && <p className="m-0 font-serif text-note text-ink">Erreur : rythmes croissants, positifs, dont 1 attendus.</p>}
      <p className={NOTE}>{note}</p>
    </div>
  );
}
