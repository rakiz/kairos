import type { EtradeImportResult } from "../../io/etrade";
import type { FxStore } from "../../fx/store";
import { Zone } from "./CompletionFields";
import LotsTable from "./LotsTable";
import ChecksReport from "./ChecksReport";

interface ReadFieldsZoneProps {
  result: EtradeImportResult;
  fx: FxStore;
}

// The read view of the files (design-import-completion-ux §6.2 zone 4): the parsed lots and the reconciliation and
// residual sections, closed by default. The rejects are a separate zone of the completion (ChecksReport part "rejects").
export default function ReadFieldsZone({ result, fx }: ReadFieldsZoneProps) {
  return (
    <Zone id="zone-read" title="Données lues dans les fichiers">
      <LotsTable result={result} fx={fx} />
      <ChecksReport result={result} part="read" />
    </Zone>
  );
}
