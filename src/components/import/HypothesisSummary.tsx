import type { HypothesisEntry, HypothesisField } from "../../types/domain";
import type { ImportSummary } from "../../io/completion";
import { NOTE } from "./CompletionFields";
import type { AVerifierLine } from "./gate";
import { revealField } from "./gate";

const total = (counts: ImportSummary, field: HypothesisField): number => Object.values(counts.hypothesisByField[field]).reduce((sum, n) => sum + n, 0);

// A line points at the first input of its field: the first hypothesis in assembly order owns that input.
const targetOf = (hypotheses: HypothesisEntry[], field: HypothesisField): string =>
  `field-${field}-${hypotheses.find((entry) => entry.field === field)?.subject ?? ""}`;

// The advisory inventory (rev 2.1 §3 B): one line per hypothesis kind, never a readiness input.
export function summaryLines(counts: ImportSummary, hypotheses: HypothesisEntry[]): AVerifierLine[] {
  const rsu = counts.availableFromByLotKind.RSU;
  const espp = counts.availableFromByLotKind.ESPP;
  const vestFuture = counts.hypothesisByField.vestPricePerShare.propose;
  const vestAbsent = counts.hypothesisByField.vestPricePerShare.hypothese;
  const sellable = targetOf(hypotheses, "availableFromDate");
  const lines: (AVerifierLine | false)[] = [
    rsu > 0 && { key: "sellable-rsu", text: `À vérifier : ${rsu} lots RSU, vest + 365 jours (restriction du plan)`, id: sellable, count: rsu },
    espp > 0 && { key: "sellable-espp", text: `À vérifier : ${espp} lots ESPP, date d'achat (fenêtres non connues)`, id: sellable, count: espp },
    total(counts, "isQualified") > 0 && { key: "qualified", text: `À vérifier : Qualification : ${total(counts, "isQualified")} attributions non qualifiées par défaut — hypothèse fiscale`, id: targetOf(hypotheses, "isQualified"), count: total(counts, "isQualified") },
    vestFuture > 0 && { key: "vest-future", text: `À vérifier : Prix de vest futur : ${vestFuture} tranches au prix comptable actuel — proposition, base fiscale`, id: targetOf(hypotheses, "vestPricePerShare"), count: vestFuture },
    vestAbsent > 0 && { key: "vest-absent", text: `À vérifier : Prix de vest absent du fichier : ${vestAbsent} lots au prix comptable actuel — hypothèse fiscale`, id: targetOf(hypotheses, "vestPricePerShare"), count: vestAbsent },
    total(counts, "discountTaxedViaPayroll") > 0 && { key: "discount", text: `À vérifier : Rabais ESPP soumis à la paie : ${total(counts, "discountTaxedViaPayroll")} achats — hypothèse fiscale`, id: targetOf(hypotheses, "discountTaxedViaPayroll"), count: total(counts, "discountTaxedViaPayroll") },
    total(counts, "grantDate") > 0 && { key: "grant", text: `À vérifier : Date d'attribution : ${total(counts, "grantDate")} lots, première date d'acquisition`, id: targetOf(hypotheses, "grantDate"), count: total(counts, "grantDate") },
    total(counts, "capitalGains") > 0 && { key: "capital", text: `À vérifier : Plus-values en capital : ${total(counts, "capitalGains")} années à 0 — sans effet sur la simulation`, id: targetOf(hypotheses, "capitalGains"), count: total(counts, "capitalGains") },
    total(counts, "residualSalePrice") > 0 && { key: "residual", text: `À vérifier : Prix de vente après horizon : ${total(counts, "residualSalePrice")} ventes au prix comptable actuel — hypothèse fiscale`, id: targetOf(hypotheses, "residualSalePrice"), count: total(counts, "residualSalePrice") },
  ];
  return lines.filter((line): line is AVerifierLine => line !== false);
}

// The À vérifier group of Z2: the gate owns the list, this component only reads it.
export default function HypothesisSummary({ lines }: { lines: AVerifierLine[] }) {
  return (
    <div className="space-y-2">
      <p className="m-0 font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink-muted">À vérifier</p>
      {lines.length === 0 && <p className={NOTE}>Aucune valeur à vérifier.</p>}
      <ul className="m-0 list-none space-y-1 p-0 font-serif text-note text-ink">
        {lines.map((line) => (
          <li key={line.key}>
            <a className="underline" href={`#${line.id}`} onClick={(event) => { event.preventDefault(); revealField(line.id); }}>{line.text}</a>
          </li>
        ))}
      </ul>
      <p className={NOTE}>Les réponses saisies ici ne sont pas conservées : un nouvel import les redemande. Un lot déjà présent n'est pas remplacé (identifiant).</p>
    </div>
  );
}
