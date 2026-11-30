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

// Design-import-completion-ux §6.2: the closed zones in their order (qualification, lots, years, rejects), then the
// optional fields and the context, both in disclosures. The read zone sits above the completion (EtradeImportView).
export default function CompletionForm(props: CompletionFormProps) {
  const { result, assembled, manual, onManual, optional, onOptional, context, contextSaved, onContextSave } = props;
  return (
    <div className="space-y-8">
      <QualificationPanel result={result} manual={manual} onManual={onManual} />
      <LotCorrections assembled={assembled} manual={manual} onChange={onManual} />
      <YearsAndSales result={result} assembled={assembled} manual={manual} onChange={onManual} />
      <ChecksReport result={result} part="rejects" />
      <details className="border-t border-hair pt-4">
        <summary className="cursor-pointer font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink-muted">Champs facultatifs</summary>
        <div className="mt-4"><OptionalFields assembled={assembled} optional={optional} onChange={onOptional} /></div>
      </details>
      <ContextSection context={context} saved={contextSaved} onSave={onContextSave} regimeYears={regimeYearsOf(result)} esppExcludedFromGrossIncome={assembled.esppExcludedFromGrossIncome} />
    </div>
  );
}
