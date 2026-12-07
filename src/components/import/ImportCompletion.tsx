import { useState } from "react";
import { RULES } from "../../data/defaults";
import { assembleEtradeImport, type AssembledImport, type ManualInputs } from "../../io/assemble";
import type { EtradeImportResult } from "../../io/etrade";
import { commitPayload, mergeRealizedGains, summaryOf, type CommitPayload, type ImportSummary, type OptionalInputs, type OptionalLotFields } from "../../io/completion";
import type { ImportCommit, ImportCommitOutcome } from "../../hooks/usePortfolio";
import type { ClientContext, HypothesisEntry } from "../../types/domain";
import CompletionForm from "./CompletionForm";
import CommitGate, { checkKey } from "./CommitGate";
import { droppedLinesOf } from "./ChecksReport";
import { checkRowOf, droppedLineItems, gapRowOf, type Gate, type GateRow } from "./gate";
import { summaryLines } from "./HypothesisSummary";
import { BudgetAddends } from "./RemainingGaps";

type FailingCheck = EtradeImportResult["checks"][number];

// The whole import as a count source (§6.4, W6): every distinct default of the assembled import, no lot list.
function wholeImport(assembled: AssembledImport): CommitPayload {
  return { lots: [], sales: [], realizedGains: [], esppExcludedFromGrossIncome: assembled.esppExcludedFromGrossIncome, skippedYears: [], hypotheses: assembled.hypotheses };
}

// One gate, built once per render: every readiness input becomes exactly one Bloquant row.
function gateOf(assembled: AssembledImport, failing: FailingCheck[], dropped: GateRow[], acks: Record<string, boolean>, counts: ImportSummary, hypotheses: HypothesisEntry[]): Gate {
  const bloquant = [
    ...assembled.pending.filter((gap) => gap.blocking).map(gapRowOf),
    ...failing.map((check, index) => ({ check, index }))
      .filter(({ check }) => acks[checkKey(check)] !== true)
      .map(({ check, index }) => checkRowOf(check, checkKey(check), index)),
    ...dropped.filter((row) => acks[row.key] !== true),
  ];
  return { bloquant, aVerifier: summaryLines(counts, hypotheses), ready: bloquant.length === 0 };
}

function withCommittedContext(base: ClientContext, payload: CommitPayload): ClientContext {
  return {
    ...base,
    realizedGains: mergeRealizedGains(base.realizedGains, payload.realizedGains),
    esppExcludedFromGrossIncome: base.esppExcludedFromGrossIncome || payload.esppExcludedFromGrossIncome,
  };
}

export interface ImportCompletionProps {
  result: EtradeImportResult;
  clientContext: ClientContext;
  commitImport: (commit: ImportCommit) => ImportCommitOutcome;
  report: (summary: ImportSummary) => void;
  reset: () => void;
}

// Completion and commit (§7.4 items 7-8). The gate sits above the corrections; a commit lands the payload, reports
// the counts, and resets the import session.
export default function ImportCompletion({ result, clientContext, commitImport, report, reset }: ImportCompletionProps) {
  const [manual, setManual] = useState<ManualInputs>({});
  const [optional, setOptional] = useState<OptionalInputs>({});
  const [acks, setAcks] = useState<Record<string, boolean>>({});
  const [savedContext, setSavedContext] = useState<ClientContext | null>(null);

  const assembled = assembleEtradeImport(result, manual, RULES);
  const failing = result.checks.filter((check) => !check.ok);
  const dropped = droppedLineItems(result);
  const counts = summaryOf(wholeImport(assembled), [], droppedLinesOf(result));
  const gate = gateOf(assembled, failing, dropped, acks, counts, assembled.hypotheses);

  function patchManual(patch: Partial<ManualInputs>) {
    setManual((current) => ({ ...current, ...patch }));
  }

  function patchOptional(lotId: string, patch: OptionalLotFields) {
    setOptional((current) => ({ ...current, [lotId]: { ...current[lotId], ...patch } }));
  }

  function commit() {
    const payload = commitPayload(assembled, optional);
    const context = withCommittedContext(savedContext ?? clientContext, payload);
    const outcome = commitImport({ lots: payload.lots, sales: payload.sales, context });
    const added = new Set(outcome.added);
    report(summaryOf({ ...payload, lots: payload.lots.filter((lot) => added.has(lot.id)), sales: payload.sales.filter((sale) => added.has(sale.lotId)) }, outcome.skipped, droppedLinesOf(result)));
    reset();
  }

  return (
    <div className="space-y-8">
      <CommitGate
        gate={gate}
        acks={acks}
        onAck={(key, checked) => setAcks((current) => ({ ...current, [key]: checked }))}
        onCommit={commit}
      >
        <BudgetAddends assembled={assembled} manual={manual} onChange={patchManual} />
      </CommitGate>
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
    </div>
  );
}
