import { useCallback, useState } from "react";
import { DEMO_CONTEXT, DEMO_LOTS } from "../data/demo";
import { defaultClientContext } from "../data/defaults";
import type { ClientContext, Lot } from "../types/domain";

export interface Portfolio {
  lots: readonly Lot[];
  clientContext: ClientContext;
  addLot: (lot: Lot) => void;
  // Replaces the lot with the same id; unknown ids are ignored.
  updateLot: (lot: Lot) => void;
  removeLot: (id: string) => void;
  setClientContext: (context: ClientContext) => void;
  // Loads the « Cas type Tech » demo, replacing the whole dossier.
  resetDemo: () => void;
}

// In-memory state only. Persistence (localStorage, .json) is wave 4.
export function usePortfolio(): Portfolio {
  const [lots, setLots] = useState<readonly Lot[]>([]);
  const [clientContext, setClientContextState] = useState<ClientContext>(defaultClientContext);

  const addLot = useCallback((lot: Lot) => {
    setLots((current) => [...current, lot]);
  }, []);

  const updateLot = useCallback((lot: Lot) => {
    setLots((current) => current.map((entry) => (entry.id === lot.id ? lot : entry)));
  }, []);

  const removeLot = useCallback((id: string) => {
    setLots((current) => current.filter((entry) => entry.id !== id));
  }, []);

  const setClientContext = useCallback((context: ClientContext) => {
    setClientContextState(context);
  }, []);

  const resetDemo = useCallback(() => {
    setLots(DEMO_LOTS);
    setClientContextState(DEMO_CONTEXT);
  }, []);

  return { lots, clientContext, addLot, updateLot, removeLot, setClientContext, resetDemo };
}
