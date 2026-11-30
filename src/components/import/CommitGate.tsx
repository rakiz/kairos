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

// §4.4 (N6): two counts, two sentences. The blocking count is data; the unacknowledged checks are integrity acks.
// The failing checks are folded in a closed disclosure; their acknowledgements stay inside it.
export default function CommitGate({ failing, acks, onAck, blockingCount, ready, onCommit }: CommitGateProps) {
  const unacknowledged = failing.filter((check) => acks[checkKey(check)] !== true).length;
  return (
    <section aria-label="Validation de l'import" id="zone-commit" className="border-t border-ink pt-4 space-y-4">
      <p className={KICKER}>Validation</p>
      {!ready && blockingCount > 0 && <p className={NOTE}>{`${blockingCount} champ(s) bloquant(s) restant(s).`}</p>}
      <details id="zone-checks" className="border-t border-hair pt-2">
        <summary className="cursor-pointer font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink-muted">
          Contrôles en écart
          <span className="ml-2 tabular text-ink">({failing.length})</span>
        </summary>
        <div className="mt-3 space-y-3">
          {failing.length === 0 && <p className={NOTE}>Aucun contrôle en écart.</p>}
          {failing.map((check) => (
            <div key={checkKey(check)} className="space-y-1">
              <p className="m-0 font-serif text-note text-ink">{check.name} : attendu {check.expected}, relevé {check.actual}, écart.</p>
              <Acknowledge label="J'ai pris connaissance de cet écart." checked={acks[checkKey(check)] === true} onChange={(checked) => onAck(checkKey(check), checked)} />
            </div>
          ))}
        </div>
      </details>
      {!ready && unacknowledged > 0 && <p className={NOTE}>{`${unacknowledged} contrôle(s) en écart à acquitter.`}</p>}
      <button type="button" className={BUTTON} disabled={!ready} onClick={onCommit}>Valider l'import</button>
    </section>
  );
}
