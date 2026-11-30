import { useState } from "react";
import { RULES } from "../../data/defaults";
import { assembleEtradeImport, canCommit, type AssembledImport, type ManualInputs } from "../../io/assemble";
import type { EtradeImportResult } from "../../io/etrade";
import { commitPayload, mergeRealizedGains, summaryOf, type CommitPayload, type ImportSummary, type OptionalInputs, type OptionalLotFields } from "../../io/completion";
import type { ImportCommit, ImportCommitOutcome } from "../../hooks/usePortfolio";
import type { ClientContext } from "../../types/domain";
import CompletionForm from "./CompletionForm";
import CommitGate, { checkKey } from "./CommitGate";
import { droppedLinesOf } from "./ChecksReport";
import HypothesisSummary from "./HypothesisSummary";
import RemainingGaps from "./RemainingGaps";

// The whole import as a count source (§6.4, W6): every distinct default of the assembled import, no lot list.
function wholeImport(assembled: AssembledImport): CommitPayload {
  return { lots: [], sales: [], realizedGains: [], esppExcludedFromGrossIncome: assembled.esppExcludedFromGrossIncome, skippedYears: [], hypotheses: assembled.hypotheses };
}

export interface ImportCompletionProps {
  result: EtradeImportResult;
  clientContext: ClientContext;
  commitImport: (commit: ImportCommit) => ImportCommitOutcome;
  report: (summary: ImportSummary) => void;
  reset: () => void;
}

// Completion and commit (§7.4 items 7-8). The gate is recomputed on each change; a commit lands the payload in the
// store, reports the counts, and resets the import session.
export default function ImportCompletion({ result, clientContext, commitImport, report, reset }: ImportCompletionProps) {
  const [manual, setManual] = useState<ManualInputs>({});
  const [optional, setOptional] = useState<OptionalInputs>({});
  const [acks, setAcks] = useState<Record<string, boolean>>({});
  const [savedContext, setSavedContext] = useState<ClientContext | null>(null);

  const assembled = assembleEtradeImport(result, manual, RULES);
  const failing = result.checks.filter((check) => !check.ok);
  const blockingCount = assembled.pending.filter((gap) => gap.blocking).length;
  const droppedLines = droppedLinesOf(result);
  const unacknowledged = failing.filter((check) => acks[checkKey(check)] !== true).length;
  const counts = summaryOf(wholeImport(assembled), [], droppedLines);
  const ready = canCommit(assembled) && failing.every((check) => acks[checkKey(check)] === true);

  function patchManual(patch: Partial<ManualInputs>) {
    setManual((current) => ({ ...current, ...patch }));
  }

  function patchOptional(lotId: string, patch: OptionalLotFields) {
    setOptional((current) => ({ ...current, [lotId]: { ...current[lotId], ...patch } }));
  }

  function commit() {
    const payload = commitPayload(assembled, optional);
    const base = savedContext ?? clientContext;
    const context: ClientContext = {
      ...base,
      realizedGains: mergeRealizedGains(base.realizedGains, payload.realizedGains),
      esppExcludedFromGrossIncome: base.esppExcludedFromGrossIncome || payload.esppExcludedFromGrossIncome,
    };
    const outcome = commitImport({ lots: payload.lots, sales: payload.sales, context });
    const added = new Set(outcome.added);
    report(summaryOf({ ...payload, lots: payload.lots.filter((lot) => added.has(lot.id)), sales: payload.sales.filter((sale) => added.has(sale.lotId)) }, outcome.skipped, droppedLines));
    reset();
  }

  return (
    <div className="space-y-8">
      <HypothesisSummary counts={counts} blockingCount={blockingCount} failingCount={unacknowledged} />
      <RemainingGaps assembled={assembled} manual={manual} onChange={patchManual} />
      <CompletionForm
        result={result}
        assembled={assembled}
        manual={manual}
        onManual={patchManual}
        optional={optional}
        onOptional={patchOptional}
        context={savedContext ?? clientContext}
        contextSaved={savedContext !== null}
        onContextSave={setSavedContext}
      />
      <CommitGate
        failing={failing}
        acks={acks}
        onAck={(key, checked) => setAcks((current) => ({ ...current, [key]: checked }))}
        blockingCount={blockingCount}
        ready={ready}
        onCommit={commit}
      />
    </div>
  );
}
