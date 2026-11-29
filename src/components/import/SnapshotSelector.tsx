import type { EtradeImportResult } from "../../io/etrade";

interface SnapshotSelectorProps {
  identities: string[];
  chosen: string;
  conflicts: EtradeImportResult["conflicts"];
  onChoose: (identity: string) => void;
}

const KICKER = "font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";

// One snapshot is selected, never merged (§5.4). The grant differences with the other snapshot come from the mapper.
function describe(identity: string): string {
  if (identity === "") return "Aucune détention exploitable";
  return identity.split(";").map((part) => `${part.replace("|", " : ")} action(s) non acquise(s)`).join(" ; ");
}

export default function SnapshotSelector({ identities, chosen, conflicts, onChoose }: SnapshotSelectorProps) {
  const differences = conflicts.filter((conflict) => conflict.subject.startsWith("snapshot grant"));
  return (
    <section aria-label="Instantané de détention" className="mt-8 border-t border-ink pt-4">
      <p className={KICKER}>Instantané retenu</p>
      {identities.length === 0 && <p className="mt-2 font-serif text-note italic text-ink-muted">Aucun instantané de détention lu.</p>}
      <div role="radiogroup" aria-label="Instantané" className="mt-2 space-y-2">
        {identities.map((identity, index) => (
          <label key={identity} className="flex items-baseline gap-3 font-serif text-note text-ink">
            <input type="radio" name="snapshot" value={identity} checked={identity === chosen} onChange={() => onChoose(identity)} />
            <span>Instantané {index + 1} : {describe(identity)}</span>
          </label>
        ))}
      </div>
      {differences.length > 0 && (
        <ul className="mt-3 space-y-1 font-serif text-note text-ink-muted">
          {differences.map((difference) => (
            <li key={difference.subject}>{difference.subject.replace("snapshot grant ", "Grant ")} : {difference.detail}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
