import type { ReactNode } from "react";
import type { EtradeImportResult } from "../../io/etrade";
import { Acknowledge, KICKER, NOTE } from "./CompletionFields";
import type { Gate, GateLink, GateRow } from "./gate";
import { revealField } from "./gate";
import HypothesisSummary from "./HypothesisSummary";

type FailingCheck = EtradeImportResult["checks"][number];

// An acknowledgement is bound to what was acknowledged: the name AND the numbers. A re-run that changes the numbers re-asks.
export const checkKey = (check: FailingCheck): string => `${check.name}|${check.expected}|${check.actual}`;

const BUTTON = "border-b border-ink pb-px font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink disabled:border-hair disabled:text-ink-muted disabled:cursor-not-allowed";
const ROW = "border-b border-hair py-2 font-serif text-note text-ink";

function ZoneLink({ link }: { link: GateLink }) {
  return (
    <a className="ml-2 underline" href={`#${link.id}`} onClick={(event) => { event.preventDefault(); revealField(link.id); }}>
      {link.label}
    </a>
  );
}

function GateRowView({ row, acks, onAck }: { row: GateRow; acks: Record<string, boolean>; onAck: (key: string, checked: boolean) => void }) {
  const ack = row.ack;
  return (
    <li className={ROW}>
      <p className="m-0">{row.text}</p>
      {row.link !== undefined && <ZoneLink link={row.link} />}
      {ack !== undefined && (
        <div className="mt-1">
          <Acknowledge id={ack.id} label={ack.label} checked={acks[ack.key] === true} onChange={(checked) => onAck(ack.key, checked)} />
        </div>
      )}
    </li>
  );
}

interface CommitGateProps {
  gate: Gate;
  acks: Record<string, boolean>;
  onAck: (key: string, checked: boolean) => void;
  onCommit: () => void;
  children?: ReactNode;
}

// Z2 (rev 2.1 §3 B): blocking rows stay open in the flow; the advisory group never changes the button.
export default function CommitGate({ gate, acks, onAck, onCommit, children }: CommitGateProps) {
  const { bloquant, aVerifier, ready } = gate;
  const values = aVerifier.reduce((sum, line) => sum + line.count, 0);
  return (
    <section aria-label="Validation de l'import" id="zone-commit" className="border-t border-ink pt-4 space-y-4">
      <p className={KICKER}>Validation</p>
      {ready ? (
        <>
          <p className="m-0 font-serif text-note text-ink">Tout est renseigné. Vous pouvez valider l'import.</p>
          <p className={NOTE}>{`${values} valeur(s) à vérifier seront enregistrées comme hypothèses.`}</p>
        </>
      ) : (
        <>
          <h3 className="m-0 font-serif text-note text-ink">{`Validation bloquée : ${bloquant.length} élément(s) à renseigner ou à confirmer.`}</h3>
          <p className="m-0 font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink-muted">Bloquant</p>
          <ul className="m-0 list-none space-y-1 p-0">
            {bloquant.map((row) => <GateRowView key={row.key} row={row} acks={acks} onAck={onAck} />)}
          </ul>
          {children}
        </>
      )}
      <HypothesisSummary lines={aVerifier} />
      <button type="button" className={BUTTON} disabled={!ready} onClick={onCommit}>Valider l'import</button>
    </section>
  );
}
