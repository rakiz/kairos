import type { AssembledImport, ManualInputs } from "../../io/assemble";
import type { EtradeImportResult } from "../../io/etrade";
import type { OptionalInputs, OptionalLotFields } from "../../io/completion";
import type { ClientContext } from "../../types/domain";
import QualifiedGrants from "./QualifiedGrants";
import LotBlockingFields from "./LotBlockingFields";
import YearsAndSales from "./YearsAndSales";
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

// §7.4.7: the blocking fields first, then the optional fields and the context, both in disclosures.
export default function CompletionForm(props: CompletionFormProps) {
  const { result, assembled, manual, onManual, optional, onOptional, context, contextSaved, onContextSave } = props;
  return (
    <div className="space-y-8">
      <QualifiedGrants result={result} manual={manual} onChange={(grant, qualified) => onManual({ isQualified: { ...manual.isQualified, [grant]: qualified } })} />
      <LotBlockingFields result={result} assembled={assembled} manual={manual} onChange={onManual} />
      <YearsAndSales result={result} assembled={assembled} manual={manual} onChange={onManual} />
      <details className="border-t border-hair pt-4">
        <summary className="cursor-pointer font-sans text-label font-semibold uppercase tracking-[0.14em] text-ink-muted">Champs facultatifs</summary>
        <div className="mt-4"><OptionalFields assembled={assembled} optional={optional} onChange={onOptional} /></div>
      </details>
      <ContextSection context={context} saved={contextSaved} onSave={onContextSave} regimeYears={regimeYearsOf(result)} esppExcludedFromGrossIncome={assembled.esppExcludedFromGrossIncome} />
    </div>
  );
}
