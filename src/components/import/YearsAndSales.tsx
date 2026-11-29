import type { AssembledImport, ManualInputs } from "../../io/assemble";
import type { EtradeImportResult } from "../../io/etrade";
import { Acknowledge, KICKER, NOTE, NumberEntry } from "./CompletionFields";
import { withEntry } from "./LotBlockingFields";

interface YearsAndSalesProps {
  result: EtradeImportResult;
  assembled: AssembledImport;
  manual: ManualInputs;
  onChange: (patch: Partial<ManualInputs>) => void;
}

// §7.4.7c, blocking on every past-sale year: capitalGains is manual-required on each year (§7.4 step 4). A complete
// year shows its computed qualifiedGain (read-only). An incomplete year (R2-B4) has no computed qualifiedGain: the
// user enters it and acknowledges the year (arbitration 9.5).
function PastSaleYears({ result, manual, onChange }: Omit<YearsAndSalesProps, "assembled">) {
  return (
    <>
      {result.realizedGains.map((entry) => {
        const acknowledged = manual.acknowledgedYears?.includes(entry.year) ?? false;
        return (
          <div key={entry.year} className="mt-4 space-y-3">
            {entry.complete ? (
              <p className={NOTE}>Année {entry.year} : plus-value qualifiée calculée par l'import, {formatAmount(entry.qualifiedGain.value)} €.</p>
            ) : (
              <>
                <p className={NOTE}>Année {entry.year} : l'import ne peut pas calculer ces plus-values, une vente pré-horizon n'a pas de prix (saisie manuelle).</p>
                <Acknowledge label={`J'ai pris connaissance de l'année ${entry.year} incomplète.`} checked={acknowledged}
                  onChange={(checked) => onChange({ acknowledgedYears: checked ? [...(manual.acknowledgedYears ?? []), entry.year] : (manual.acknowledgedYears ?? []).filter((year) => year !== entry.year) })} />
                <NumberEntry label={`Plus-value qualifiée de l'année ${entry.year}, saisie manuelle`} unit="€" value={manual.qualifiedGainByYear?.[entry.year]}
                  onChange={(value) => onChange({ qualifiedGainByYear: withEntry(manual.qualifiedGainByYear, String(entry.year), value) as Record<number, number> })} />
              </>
            )}
            <NumberEntry label={`Plus-values de l'année ${entry.year} (capital), saisie manuelle`} unit="€" value={manual.capitalGainsByYear?.[entry.year]}
              onChange={(value) => onChange({ capitalGainsByYear: withEntry(manual.capitalGainsByYear, String(entry.year), value) as Record<number, number> })} />
          </div>
        );
      })}
    </>
  );
}

function formatAmount(value: number | null): string {
  return value === null ? "non disponible" : String(value).replace(".", ",");
}

// §5.7, blocking: the price of each post-horizon residual sale, keyed by lot and sale date (residualSalePrice).
function ResidualPrices({ assembled, manual, onChange }: Omit<YearsAndSalesProps, "result">) {
  const sales = assembled.sales.filter((sale) => sale.salePricePerShare === null);
  return (
    <>
      {sales.map((sale) => {
        const key = `${sale.lotId}|${sale.saleDate}`;
        return (
          <div key={key} className="mt-4">
            <NumberEntry label={`Prix de vente, ${sale.lotId}, ${sale.saleDate} (USD)`} value={manual.residualSalePrice?.[key]}
              onChange={(value) => onChange({ residualSalePrice: withEntry(manual.residualSalePrice, key, value) })} />
          </div>
        );
      })}
    </>
  );
}

export default function YearsAndSales({ result, assembled, manual, onChange }: YearsAndSalesProps) {
  return (
    <section aria-label="Années incomplètes et ventes résiduelles" className="border-t border-ink pt-4">
      <p className={KICKER}>Années et ventes après horizon (bloquant)</p>
      <PastSaleYears result={result} manual={manual} onChange={onChange} />
      <ResidualPrices assembled={assembled} manual={manual} onChange={onChange} />
    </section>
  );
}
