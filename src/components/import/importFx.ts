import type { FxPair } from "../../fx/pairs";
import type { EtradeImportResult } from "../../io/etrade";

// Every imported lot is USD (Q5). Only the displayed, non-null values need a rate (FX design §6 Deliverable 3).
export const IMPORT_CURRENCY = "USD";

// The pairs of the cells LotsTable displays: RSU vest price at vest date, RSU current price at today,
// ESPP market value at purchase date. A null value yields no pair.
export function importPairs(result: EtradeImportResult, todayIso: string): FxPair[] {
  const pairs: FxPair[] = [];
  for (const lot of result.rsuLots) {
    if (lot.vestPricePerShare.value !== null) pairs.push({ currency: IMPORT_CURRENCY, requestedDate: lot.vestDate });
    if (lot.currentPricePerShare.value !== null) pairs.push({ currency: IMPORT_CURRENCY, requestedDate: todayIso });
  }
  for (const lot of result.esppLots) {
    if (lot.marketValueAtPurchasePerShare.value !== null) pairs.push({ currency: IMPORT_CURRENCY, requestedDate: lot.purchaseDate });
  }
  return pairs;
}
