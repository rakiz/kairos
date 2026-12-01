import type { ReactNode } from "react";
import type { StrategyYear } from "../../runway/types";
import Amount from "../Amount";
import D19Channel from "./D19Channel";

const LINE = "flex justify-between gap-6 border-b border-hair py-1 font-serif text-note";

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={LINE}>
      <span className="text-ink-muted">{label}</span>
      <span className="text-ink">{children}</span>
    </div>
  );
}

// One year's detail, folded and closed by default (§7.2 item 8). A stock-only row carries no tax figure (R11).
export default function YearDetail({ row, rulesYear }: { row: StrategyYear; rulesYear: number }) {
  const rulesLine = row.frozenAssumption
    ? `règles ${rulesYear} figées (D9), appliquées à l'année ${row.year}`
    : `règles ${rulesYear} de l'année`;
  return (
    <details className="border-b border-hair py-2">
      <summary className="cursor-pointer font-sans text-label font-semibold tracking-[0.14em] text-ink uppercase">
        {`Détail ${row.year}`}
      </summary>
      <div className="mt-3 grid gap-4">
        {row.row === "stockOnly" ? (
          <p className="m-0 font-serif text-note italic text-ink-muted">
            Année hors calcul du moteur : stock seul, aucun chiffre fiscal. Stock qualifié bloqué :{" "}
            <Amount value={row.blockedStock} unit="€" />.
          </p>
        ) : (
          <>
            <div>
              <p className="m-0 mb-1 font-sans text-label tracking-[0.12em] text-ink-muted uppercase">Canal plafonné</p>
              <Line label="Gain d'acquisition"><Amount value={row.acquisitionGain ?? 0} unit="€" /></Line>
              <Line label="Plafond consommé"><Amount value={row.capConsumed ?? 0} unit="€" /></Line>
              <Line label="Dépassement"><Amount value={row.overshoot ?? 0} unit="€" /></Line>
            </div>
            <div>
              <p className="m-0 mb-1 font-sans text-label tracking-[0.12em] text-ink-muted uppercase">Canal D19</p>
              <D19Channel d19={row.d19} />
            </div>
            <div>
              <p className="m-0 mb-1 font-sans text-label tracking-[0.12em] text-ink-muted uppercase">Impôt du foyer</p>
              <Line label="Base imposable du foyer"><Amount value={row.householdTaxableBase ?? 0} unit="€" /></Line>
              <Line label="TMI"><Amount value={(row.tmi ?? 0) * 100} unit="%" /></Line>
              <Line label="IR"><Amount value={row.ir ?? 0} unit="€" /></Line>
              <Line label="Prélèvements sociaux"><Amount value={row.ps ?? 0} unit="€" /></Line>
              <Line label="Autres prélèvements (activité)"><Amount value={row.activityLevies ?? 0} unit="€" /></Line>
              <Line label="CEHR"><Amount value={row.cehr ?? 0} unit="€" /></Line>
              <Line label="Impôt total"><Amount value={row.totalTax ?? 0} unit="€" /></Line>
              <Line label="Produit net de cession"><Amount value={row.netProceeds ?? 0} unit="€" /></Line>
            </div>
          </>
        )}
        <p className="m-0 font-serif text-note italic text-ink-muted">{rulesLine}</p>
      </div>
    </details>
  );
}
