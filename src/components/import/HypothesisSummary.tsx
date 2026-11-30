import type { HypothesisField } from "../../types/domain";
import type { ImportSummary } from "../../io/completion";
import { KICKER } from "./CompletionFields";

interface SummaryLine {
  key: string;
  text: string;
  href: string;
}

interface HypothesisSummaryProps {
  counts: ImportSummary;
  blockingCount: number;
  failingCount: number;
}

const total = (counts: ImportSummary, field: HypothesisField): number => Object.values(counts.hypothesisByField[field]).reduce((sum, n) => sum + n, 0);

// One line per hypothesis kind with its count (design-import-completion-ux §6.1); the sellable field emits two lines, one per lot kind. A line with no count is omitted.
export function summaryLines(counts: ImportSummary, blockingCount: number, failingCount: number): SummaryLine[] {
  const vestFuture = counts.hypothesisByField.vestPricePerShare.propose;
  const vestAbsent = counts.hypothesisByField.vestPricePerShare.hypothese;
  const lines: (SummaryLine | false)[] = [
    counts.availableFromByLotKind.RSU > 0 && { key: "sellable-rsu", text: `Disponible à partir du : ${counts.availableFromByLotKind.RSU} lots RSU, vest + 365 jours (restriction du plan)`, href: "#zone-lots" },
    counts.availableFromByLotKind.ESPP > 0 && { key: "sellable-espp", text: `Disponible à partir du : ${counts.availableFromByLotKind.ESPP} lots ESPP, date d'achat (fenêtres non connues)`, href: "#zone-lots" },
    total(counts, "isQualified") > 0 && { key: "qualified", text: `Qualification : ${total(counts, "isQualified")} attributions non qualifiées par défaut — hypothèse fiscale`, href: "#zone-qualification" },
    vestFuture > 0 && { key: "vest-future", text: `Prix de vest futur : ${vestFuture} tranches au prix comptable actuel — proposition, base fiscale`, href: "#zone-lots" },
    vestAbsent > 0 && { key: "vest-absent", text: `Prix de vest absent du fichier : ${vestAbsent} lots au prix comptable actuel — hypothèse fiscale`, href: "#zone-lots" },
    total(counts, "discountTaxedViaPayroll") > 0 && { key: "discount", text: `Rabais ESPP soumis à la paie : ${total(counts, "discountTaxedViaPayroll")} achats — hypothèse fiscale`, href: "#zone-lots" },
    total(counts, "grantDate") > 0 && { key: "grant", text: `Date d'attribution : ${total(counts, "grantDate")} lots, première date d'acquisition`, href: "#zone-lots" },
    total(counts, "capitalGains") > 0 && { key: "capital", text: `Plus-values en capital : ${total(counts, "capitalGains")} années à 0 — sans effet sur la simulation`, href: "#zone-years" },
    total(counts, "residualSalePrice") > 0 && { key: "residual", text: `Prix de vente après horizon : ${total(counts, "residualSalePrice")} ventes au prix comptable actuel — hypothèse fiscale`, href: "#zone-years" },
    blockingCount > 0 && { key: "blocking", text: `${blockingCount} élément(s) bloquant(s)`, href: "#zone-remaining" },
    failingCount > 0 && { key: "failing", text: `${failingCount} contrôle(s) en écart à acquitter`, href: "#zone-commit" },
  ];
  return lines.filter((line): line is SummaryLine => line !== false);
}

// The summary zone, always visible (design-import-completion-ux §6.1). Every count comes from the one ImportSummary.
export default function HypothesisSummary({ counts, blockingCount, failingCount }: HypothesisSummaryProps) {
  const lines = summaryLines(counts, blockingCount, failingCount);
  const dropped = counts.droppedLines;
  return (
    <section aria-label="Synthèse de l'import" className="border-t border-ink pt-4 space-y-3">
      <p className={KICKER}>Synthèse</p>
      {lines.length === 0 && dropped === 0 && <p className="m-0 font-serif text-note italic text-ink-muted">Aucune hypothèse ni blocage.</p>}
      <ul className="m-0 list-none space-y-1 p-0 font-serif text-note text-ink">
        {lines.map((line) => <li key={line.key}><a className="underline" href={line.href}>{line.text}</a></li>)}
        {dropped > 0 && <li><a className="underline" href="#zone-rejects">{dropped} ligne(s) rejetée(s) ou en conflit, détail replié</a></li>}
      </ul>
    </section>
  );
}
