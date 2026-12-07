import { useCallback, useRef, useState } from "react";
import { DEMO_CONTEXT, DEMO_LOTS } from "../data/demo";
import { defaultClientContext } from "../data/defaults";
import type { SaleEvent } from "../types/api";
import type { ClientContext, Lot } from "../types/domain";

// One committed E*TRADE import: lots and priced sales appended, the imported ids recorded (B5), and the client
// context replaced when the import produced one (realized gains and the payroll-ESPP flag are merged by the caller).
export interface ImportCommit {
  lots: Lot[];
  sales: SaleEvent[];
  context: ClientContext | null;
}

// Outcome of a commit: the lot ids appended, and the incoming ids skipped because the id already exists (never a duplicate).
export interface ImportCommitOutcome {
  added: string[];
  skipped: string[];
}

export interface Portfolio {
  lots: readonly Lot[];
  clientContext: ClientContext;
  // Post-horizon sales of the imported lots (§5.7). Manual lots have no sales entry in this store.
  sales: readonly SaleEvent[];
  // Ids of the lots that came from an import: read-only in the CRUD (B5).
  importedIds: ReadonlySet<string>;
  commitImport: (commit: ImportCommit) => ImportCommitOutcome;
  addLot: (lot: Lot) => void;
  // Replaces the lot with the same id; unknown ids are ignored.
  updateLot: (lot: Lot) => void;
  removeLot: (id: string) => void;
  setClientContext: (context: ClientContext) => void;
  // Loads the « Cas type Tech » demo, replacing the whole dossier.
  resetDemo: () => void;
}

// The boundary the continuity panel reads to state whether the dossier survives a reload. The persistence layer
// flips this flag where it is implemented; components only receive its value, never inspect storage themselves.
export const DOSSIER_PERSISTED: boolean = false;

// In-memory state only. Persistence (localStorage, .json) is wave 4.
export function usePortfolio(): Portfolio {
  const [lots, setLotsState] = useState<readonly Lot[]>([]);
  // The lot list is mirrored in a ref that every mutation updates synchronously: two commits in one batch read the
  // ids the first one appended (a render-time closure would not), so no id is appended twice.
  const lotsRef = useRef<readonly Lot[]>([]);
  const setLots = useCallback((next: readonly Lot[]) => {
    lotsRef.current = next;
    setLotsState(next);
  }, []);
  const [clientContext, setClientContextState] = useState<ClientContext>(defaultClientContext);
  const [sales, setSales] = useState<readonly SaleEvent[]>([]);
  const [importedIds, setImportedIds] = useState<ReadonlySet<string>>(new Set());

  const addLot = useCallback((lot: Lot) => {
    setLots([...lotsRef.current, lot]);
  }, [setLots]);

  const updateLot = useCallback((lot: Lot) => {
    setLots(lotsRef.current.map((entry) => (entry.id === lot.id ? lot : entry)));
  }, [setLots]);

  const removeLot = useCallback((id: string) => {
    setLots(lotsRef.current.filter((entry) => entry.id !== id));
  }, [setLots]);

  const setClientContext = useCallback((context: ClientContext) => {
    setClientContextState(context);
  }, []);

  const commitImport = useCallback((commit: ImportCommit): ImportCommitOutcome => {
    const taken = new Set(lotsRef.current.map((lot) => lot.id));
    const added: Lot[] = [];
    const skipped: string[] = [];
    for (const lot of commit.lots) {
      if (taken.has(lot.id)) {
        skipped.push(lot.id);
      } else {
        taken.add(lot.id);
        added.push(lot);
      }
    }
    const addedIds = new Set(added.map((lot) => lot.id));
    setLots([...lotsRef.current, ...added]);
    setSales((current) => [...current, ...commit.sales.filter((sale) => addedIds.has(sale.lotId))]);
    setImportedIds((current) => new Set([...current, ...addedIds]));
    if (commit.context !== null) setClientContextState(commit.context);
    return { added: [...addedIds], skipped };
  }, [setLots]);

  const resetDemo = useCallback(() => {
    setLots(DEMO_LOTS);
    setClientContextState(DEMO_CONTEXT);
    setSales([]);
    setImportedIds(new Set());
  }, [setLots]);

  return { lots, clientContext, sales, importedIds, addLot, updateLot, removeLot, setClientContext, commitImport, resetDemo };
}
