import type { D19YearDisplay } from "../../runway/types";
import Amount from "../Amount";

const ORIGIN: Record<D19YearDisplay["lossRiskAbsent"], string> = {
  "false-import": "importé, valeur par défaut non modifiée",
  "true-saisi": "saisi dans la complétion de l'import",
  "true-manual": "lot saisi à la main",
};

// The D19 channel of one year: salary and PFU parts after loss netting, the budget and the exception count (§3.7).
export default function D19Channel({ d19 }: { d19: D19YearDisplay | null }) {
  if (d19 === null) {
    return <p className="m-0 font-serif text-note italic text-ink-muted">Canal D19 non calculé pour cette année.</p>;
  }
  return (
    <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 font-serif text-note text-ink">
      <dt className="text-ink-muted">Part salaire D19</dt>
      <dd className="m-0"><Amount value={d19.salaryGain} unit="€" /></dd>
      <dt className="text-ink-muted">Part PFU D19</dt>
      <dd className="m-0"><Amount value={d19.pfuGain} unit="€" /></dd>
      <dt className="text-ink-muted">Budget D19 utilisé</dt>
      <dd className="m-0"><Amount value={d19.budgetUsed} unit="€" /></dd>
      <dt className="text-ink-muted">Ventes avec exception de perte</dt>
      <dd className="m-0"><Amount value={d19.exceptionTranches} unit="vente(s)" /></dd>
      <dt className="text-ink-muted">Base D19</dt>
      <dd className="m-0">{d19.basis === "h20" ? "H20 : gain d'acquisition (performance non renseignée)" : "gain d'acquisition"}</dd>
      <dt className="text-ink-muted">Perte absente (lossRiskAbsent)</dt>
      <dd className="m-0">{`${d19.lossRiskAbsent === "false-import" ? "false" : "true"} : ${ORIGIN[d19.lossRiskAbsent]}`}</dd>
    </dl>
  );
}
