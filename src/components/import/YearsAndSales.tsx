import type { AssembledImport, ManualInputs } from "../../io/assemble";
import type { EtradeImportResult } from "../../io/etrade";
import type { HypothesisEntry, HypothesisField } from "../../types/domain";
import { Acknowledge, NOTE, NumberEntry, Zone } from "./CompletionFields";
import { withEntry } from "./formEntries";

// Zone links target the first input of a field's first hypothesis (rev 2.1 §3 B).
type FirstOf = (field: HypothesisField) => string | undefined;

const MARK = "font-sans text-label uppercase tracking-[0.12em] text-ink-muted";

interface YearsAndSalesProps {
  result: EtradeImportResult;
  assembled: AssembledImport;
  manual: ManualInputs;
  onChange: (patch: Partial<ManualInputs>) => void;
}

// Past-sale years (design-import-completion-ux §6.2 zone 3). capitalGains defaults to 0 (hypothesis, not fiscal); it
// stays editable. A complete year shows its computed qualifiedGain (read-only). An incomplete year (R2-B4) has none:
// the user enters it and acknowledges the year, the only blocking entries of this zone.
function PastSaleYears({ result, manual, onChange, first, hypotheses }: Omit<YearsAndSalesProps, "assembled"> & { first: FirstOf; hypotheses: HypothesisEntry[] }) {
  return (
    <>
      {result.realizedGains.map((entry) => {
        const acknowledged = manual.acknowledgedYears?.includes(entry.year) ?? false;
        const year = String(entry.year);
        const capital = hypotheses.find((item) => item.field === "capitalGains" && item.subject === year);
        const capitalTarget = first("capitalGains") === year ? `field-capitalGains-${entry.year}` : undefined;
        return (
          <div key={entry.year} className="mt-4 space-y-3">
            {entry.complete ? (
              <p className={NOTE}>Année {entry.year} : plus-value qualifiée calculée par l'import, {formatAmount(entry.qualifiedGain.value)} €.</p>
            ) : (
              <>
                <p className={NOTE}>Année {entry.year} : l'import ne peut pas calculer ces plus-values, une vente pré-horizon n'a pas de prix (saisie manuelle).</p>
                <Acknowledge id={`field-year-${entry.year}-ack`} label={`J'ai pris connaissance de l'année ${entry.year} incomplète.`} checked={acknowledged}
                  onChange={(checked) => onChange({ acknowledgedYears: checked ? [...(manual.acknowledgedYears ?? []), entry.year] : (manual.acknowledgedYears ?? []).filter((year) => year !== entry.year) })} />
                <NumberEntry id={`field-year-${entry.year}-qualified`} label={`Plus-value qualifiée de l'année ${entry.year}, saisie manuelle`} unit="€" value={manual.qualifiedGainByYear?.[entry.year]}
                  onChange={(value) => onChange({ qualifiedGainByYear: withEntry(manual.qualifiedGainByYear, String(entry.year), value) as Record<number, number> })} />
              </>
            )}
            <NumberEntry id={capitalTarget} label={`Plus-values de l'année ${entry.year} (capital), saisie manuelle`} unit="€" value={manual.capitalGainsByYear?.[entry.year] ?? 0}
              onChange={(value) => onChange({ capitalGainsByYear: withEntry(manual.capitalGainsByYear, String(entry.year), value) as Record<number, number> })} />
            {capital !== undefined && (
              <>
                <span className={MARK}>à vérifier — hypothèse</span>
                <p className={NOTE}>Plus-values de capital : 0 proposé, sans effet sur la simulation actuelle.</p>
              </>
            )}
          </div>
        );
      })}
    </>
  );
}

function formatAmount(value: number | null): string {
  return value === null ? "non disponible" : String(value).replace(".", ",");
}

// Post-horizon sales priced by the default (residualSalePrice hypothesis, §5.3 d), or still unpriced: a sale with no
// account price has no default and stays blocking, so its input is listed too. A sale stays listed while the user
// corrects it: its key is kept by the manual entry, so the input does not vanish on the first keystroke. The mark and
// the notice show only while the price is still the default.
function ResidualPrices({ assembled, manual, onChange, first }: Omit<YearsAndSalesProps, "result"> & { first: FirstOf }) {
  const hypotheses = new Map(assembled.hypotheses.filter((entry) => entry.field === "residualSalePrice").map((entry) => [entry.subject, entry]));
  const unpriced = assembled.sales.filter((sale) => sale.salePricePerShare === null).map((sale) => `${sale.lotId}|${sale.saleDate}`);
  const keys = [...new Set([...hypotheses.keys(), ...unpriced, ...Object.keys(manual.residualSalePrice ?? {})])];
  return (
    <>
      {keys.map((key) => {
        const sale = assembled.sales.find((item) => `${item.lotId}|${item.saleDate}` === key);
        const entry = hypotheses.get(key);
        if (sale === undefined) return null;
        return (
          <div key={key} className="mt-4 space-y-1"
            id={first("residualSalePrice") === key ? `field-residualSalePrice-${key}` : undefined}
            tabIndex={first("residualSalePrice") === key ? -1 : undefined}>
            <NumberEntry id={`field-sale-${key}`}
              label={`Prix de vente, ${sale.lotId}, ${sale.saleDate} (USD)`} value={manual.residualSalePrice?.[key] ?? sale.salePricePerShare ?? undefined}
              onChange={(value) => onChange({ residualSalePrice: withEntry(manual.residualSalePrice, key, value) })} />
            {entry !== undefined && (
              <>
                <span className={MARK}>à vérifier — hypothèse fiscale</span>
                <p className={NOTE}>{entry.notice}</p>
              </>
            )}
          </div>
        );
      })}
    </>
  );
}

export default function YearsAndSales({ result, assembled, manual, onChange }: YearsAndSalesProps) {
  const first: FirstOf = (field) => assembled.hypotheses.find((item) => item.field === field)?.subject;
  return (
    <Zone id="zone-years" title="Années et ventes après horizon" count={result.realizedGains.length}>
      <PastSaleYears result={result} manual={manual} onChange={onChange} first={first} hypotheses={assembled.hypotheses} />
      <ResidualPrices assembled={assembled} manual={manual} onChange={onChange} first={first} />
    </Zone>
  );
}
