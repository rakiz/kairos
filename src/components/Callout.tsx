import { useState, type ReactNode } from "react";

interface CalloutProps {
  label: string;
  /** Level 1: always visible. */
  children: ReactNode;
  /** Level 2: revealed by the « Détail » toggle. */
  detail?: ReactNode;
}

export default function Callout({ label, children, detail }: CalloutProps) {
  const [open, setOpen] = useState(false);

  return (
    <aside className="border-l-2 border-ink py-1 pl-5">
      <p className="m-0 mb-2.5 font-sans text-label font-semibold tracking-[0.14em] text-ink uppercase">
        {label}
      </p>
      <div className="font-serif text-deck italic text-ink">{children}</div>
      {detail !== undefined && (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className="mt-3 cursor-pointer border-b border-ink pb-px font-sans text-label font-semibold tracking-[0.14em] text-ink uppercase"
          >
            Détail
          </button>
          <div
            inert={!open}
            className={`grid transition-[grid-template-rows] duration-250 motion-reduce:transition-none ${
              open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
            }`}
          >
            <div className="overflow-hidden">
              <div className="pt-3 font-serif text-note text-ink-muted">{detail}</div>
            </div>
          </div>
        </>
      )}
    </aside>
  );
}
