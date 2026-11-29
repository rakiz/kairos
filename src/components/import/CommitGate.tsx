import type { EtradeImportResult } from "../../io/etrade";
import { Acknowledge, KICKER, NOTE } from "./CompletionFields";

type FailingCheck = EtradeImportResult["checks"][number];

// An acknowledgement is bound to what was acknowledged: the name AND the numbers. A re-run that changes the numbers re-asks.
export const checkKey = (check: FailingCheck): string => `${check.name}|${check.expected}|${check.actual}`;

interface CommitGateProps {
  failing: FailingCheck[];
  acks: Record<string, boolean>;
  onAck: (key: string, checked: boolean) => void;
  blockingCount: number;
  ready: boolean;
  onCommit: () => void;
}

const BUTTON = "border-b border-ink pb-px font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink disabled:border-hair disabled:text-ink-muted disabled:cursor-not-allowed";

// §7.4.8: the commit is enabled only when every blocking field is set AND every failing check is acknowledged.
export default function CommitGate({ failing, acks, onAck, blockingCount, ready, onCommit }: CommitGateProps) {
  return (
    <section aria-label="Validation de l'import" className="border-t border-ink pt-4 space-y-4">
      <p className={KICKER}>Contrôles en écart</p>
      {failing.length === 0 && <p className={NOTE}>Aucun contrôle en écart.</p>}
      {failing.map((check) => (
        <div key={checkKey(check)} className="space-y-1">
          <p className="m-0 font-serif text-note text-ink">{check.name} : attendu {check.expected}, relevé {check.actual}, écart.</p>
          <Acknowledge label="J'ai pris connaissance de cet écart." checked={acks[checkKey(check)] === true} onChange={(checked) => onAck(checkKey(check), checked)} />
        </div>
      ))}
      {!ready && (
        <p className={NOTE}>
          {blockingCount > 0 ? `${blockingCount} champ(s) bloquant(s) restant(s). ` : ""}
          {failing.some((check) => acks[checkKey(check)] !== true) ? "Acquitter chaque contrôle en écart." : ""}
        </p>
      )}
      <button type="button" className={BUTTON} disabled={!ready} onClick={onCommit}>Valider l'import</button>
    </section>
  );
}
