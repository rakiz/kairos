import type { AssembledImport, ManualInputs } from "../../io/assemble";
import type { EtradeImportResult } from "../../io/etrade";
import type { OptionalInputs, OptionalLotFields } from "../../io/completion";
import type { ClientContext } from "../../types/domain";
import QualificationPanel from "./QualificationPanel";
import LotCorrections from "./LotCorrections";
import YearsAndSales from "./YearsAndSales";
import ChecksReport from "./ChecksReport";
import OptionalFields from "./OptionalFields";
import ContextSection from "./ContextSection";

interface CompletionFormProps {
  result: EtradeImportResult;
  assembled: AssembledImport;
  manual: ManualInputs;
  onManual: (patch: Partial<ManualInputs>) => void;
  optional: OptionalInputs;
  onOptional: (lotId: string, patch: OptionalLotFields) => void;
  context: ClientContext;
  contextSaved: boolean;
  onContextSave: (context: ClientContext) => void;
}

// The past-sale years of the import and the horizon year, ascending: each needs a capital-gains regime (PFU by default).
export function regimeYearsOf(result: EtradeImportResult): number[] {
  return [...new Set([...result.realizedGains.map((entry) => entry.year), result.horizonStartYear])].sort((left, right) => left - right);
}

// Rev 2.1 §3 A: Z3 (qualification, lots, years), Z4 (rejects), then Z6 (optional fields and context), all closed by
// default. Z5 (read) is the closed zone above this form in EtradeImportView; Z2 (gate) is above it in ImportCompletion.
export default function CompletionForm(props: CompletionFormProps) {
  const { result, assembled, manual, onManual, optional, onOptional, context, contextSaved, onContextSave } = props;
  const qualifiedTarget = assembled.hypotheses.find((item) => item.field === "isQualified")?.subject;
  // Z3 hosts zone-years, which holds the `field-sale-*` inputs of any residual-sale gap: never hide the zone
  // while such a row would render (a gate link targets it).
  const hasResidualSaleRows =
    assembled.hypotheses.some((item) => item.field === "residualSalePrice") ||
    assembled.sales.some((sale) => sale.salePricePerShare === null) ||
    Object.keys(manual.residualSalePrice ?? {}).length > 0;
  // Z3's named empty state (rev 2.1 §3 A): no lot, no past-sale year and no residual-sale row leaves nothing to correct.
  const noCorrections = assembled.lots.length === 0 && result.realizedGains.length === 0 && !hasResidualSaleRows;
  return (
    <div className="space-y-8">
      {noCorrections ? (
        <p className="m-0 font-serif text-note italic text-ink-muted">Aucun lot ni année à corriger.</p>
      ) : (
        <>
          <QualificationPanel result={result} manual={manual} onManual={onManual} qualifiedTarget={qualifiedTarget} />
          <LotCorrections assembled={assembled} manual={manual} onChange={onManual} />
          <YearsAndSales result={result} assembled={assembled} manual={manual} onChange={onManual} />
        </>
      )}
      <ChecksReport result={result} part="rejects" />
      <details id="zone-optional" className="border-t border-hair pt-4">
        <summary className="cursor-pointer font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink-muted">Champs facultatifs</summary>
        <div className="mt-4"><OptionalFields assembled={assembled} optional={optional} onChange={onOptional} /></div>
      </details>
      <ContextSection context={context} saved={contextSaved} onSave={onContextSave} regimeYears={regimeYearsOf(result)} esppExcludedFromGrossIncome={assembled.esppExcludedFromGrossIncome} />
    </div>
  );
}
