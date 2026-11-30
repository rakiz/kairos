import type { EngineLot, LedgerEntry } from "./types";

// Opens the display ledger: every lot's held shares are its shares minus the dossier's soldShares (runway design R4).
export function openLedger(lots: readonly EngineLot[]): LedgerEntry[] {
  const ids = new Set(lots.map(({ lot }) => lot.id));
  if (ids.size !== lots.length) throw new Error("ledger lot ids must be unique");
  return lots.map(({ lot }) => {
    const held = lot.shares - lot.soldShares;
    return { lotId: lot.id, heldShares: held, soldProjected: {}, remainingAtEnd: held };
  });
}

export function heldOf(ledger: readonly LedgerEntry[], lotId: string): number {
  const entry = ledger.find((candidate) => candidate.lotId === lotId);
  if (entry === undefined) throw new Error(`ledger has no lot "${lotId}"`);
  return entry.remainingAtEnd;
}

// Returns a new ledger with the sale recorded (the input is not mutated). Refuses a sale beyond the held shares.
export function recordSale(ledger: readonly LedgerEntry[], lotId: string, year: number, shares: number): LedgerEntry[] {
  const held = heldOf(ledger, lotId);
  if (!(shares > 0) || shares > held + 1e-6) {
    throw new Error(`sale of ${shares} shares of lot "${lotId}" exceeds the ${held} held`);
  }
  return ledger.map((entry) => {
    if (entry.lotId !== lotId) return entry;
    const previous = entry.soldProjected[year] ?? 0;
    return {
      ...entry,
      soldProjected: { ...entry.soldProjected, [year]: previous + shares },
      remainingAtEnd: entry.remainingAtEnd - shares,
    };
  });
}
