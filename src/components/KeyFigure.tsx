import type { ReactNode } from "react";

interface KeyFigureProps {
  label: string;
  value: string;
  unit?: string;
  caption: ReactNode;
}

export default function KeyFigure({ label, value, unit, caption }: KeyFigureProps) {
  return (
    <figure className="m-0 border-t border-ink pt-4">
      <figcaption className="font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase">
        {label}
      </figcaption>
      <p className="tabular opsz-72 mt-3 mb-2 font-serif text-figure font-normal tracking-[-0.03em] text-ink">
        {value}
        {unit && (
          <small className="ml-[0.08em] text-[0.42em] tracking-normal">&nbsp;{unit}</small>
        )}
      </p>
      <p className="m-0 font-serif text-note italic text-ink-muted">{caption}</p>
    </figure>
  );
}
