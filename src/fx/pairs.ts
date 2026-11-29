import type { Lot } from "../types/domain";

export interface FxPair {
  currency: string;
  requestedDate: string;
}

// A lot needs a rate only if it can be converted: EUR lots need none, and lots with a D19 amount or budget
// that cannot be converted are excluded by the converter before any rate is asked for.
export function requiredRateDates(lot: Lot, todayIso: string): string[] {
  if (lot.currency === "EUR") return [];
  if (lot.financialPerformance != null) return [];
  if ((lot.performanceBudgetConsumed ?? 0) !== 0) return [];
  const acquisitionDate = lot.kind === "RSU" ? lot.vestDate : lot.purchaseDate;
  return [...new Set([acquisitionDate, todayIso])].sort();
}

export function requiredPairs(lots: readonly Lot[], todayIso: string): FxPair[] {
  const keys = new Set<string>();
  const pairs: FxPair[] = [];
  for (const lot of lots) {
    for (const requestedDate of requiredRateDates(lot, todayIso)) {
      const key = `${lot.currency}|${requestedDate}`;
      if (keys.has(key)) continue;
      keys.add(key);
      pairs.push({ currency: lot.currency, requestedDate });
    }
  }
  return pairs;
}
