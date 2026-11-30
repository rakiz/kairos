import type { Lot } from "../types/domain";
import { requiredRateDates } from "./pairs";
import type { FxLookup } from "./store";
import type { FxErrorKind, FxRate } from "./types";

export type ReportedStatus = "converted" | "pending" | "excluded";

// The EUR view of one lot. `lot` is set only when converted; the raw store is never modified.
export interface ReportedLot {
  status: ReportedStatus;
  lot: Lot | null;
  original: { currency: string; fx: FxRate[] } | null;
  reason: string | null;
}

export type FxLookupFn = (currency: string, date: string) => FxLookup;

export const REASON_D19_AMOUNT = "montant D19 sans date";
export const REASON_D19_BUDGET = "budget D19 dérivé de prix USD : conversion à venir";
export const REASON_UNAVAILABLE = "taux indisponible";
export const REASON_CONFLICT = "taux en conflit avec le cache";
export const REASON_PENDING = "conversion en attente du taux BCE";
export const REASON_FUTURE_DATE = "date future : taux non publié";

function notConverted(status: "pending" | "excluded", reason: string): ReportedLot {
  return { status, lot: null, original: null, reason };
}

// D19 amounts without a date cannot be converted by the spot rule: excluded before any rate is asked for.
function hardExclusion(lot: Lot): string | null {
  if (lot.financialPerformance != null) return REASON_D19_AMOUNT;
  if ((lot.performanceBudgetConsumed ?? 0) !== 0) return REASON_D19_BUDGET;
  return null;
}

// A failed pair wins over a pending one: a visible terminal failure is never hidden behind a wait (D4).
function blockingReason(results: readonly FxLookup[]): ReportedLot | null {
  const conflict = results.some((r) => r.state === "unavailable" && r.reason === "cache-conflict");
  if (conflict) return notConverted("excluded", REASON_CONFLICT);
  if (results.some((r) => r.state === "unavailable" && r.reason === "future-date")) return notConverted("excluded", REASON_FUTURE_DATE);
  if (results.some((r) => r.state === "unavailable")) return notConverted("excluded", REASON_UNAVAILABLE);
  if (results.some((r) => r.state === "pending")) return notConverted("pending", REASON_PENDING);
  return null;
}

function convertFields(lot: Lot, rate: (date: string) => number, todayIso: string): Lot {
  if (lot.kind === "RSU") {
    return {
      ...lot,
      currency: "EUR",
      purchasePricePerShare: lot.purchasePricePerShare === null ? null : lot.purchasePricePerShare * rate(lot.vestDate),
      vestPricePerShare: lot.vestPricePerShare * rate(lot.vestDate),
      currentPricePerShare: lot.currentPricePerShare * rate(todayIso),
    };
  }
  return {
    ...lot,
    currency: "EUR",
    purchasePricePerShare: lot.purchasePricePerShare * rate(lot.purchaseDate),
    marketValueAtPurchasePerShare: lot.marketValueAtPurchasePerShare * rate(lot.purchaseDate),
    currentPricePerShare: lot.currentPricePerShare * rate(todayIso),
    // Inert in phase 1 and has no date of its own: not converted, not kept in the EUR view (§4.4).
    offeringStartFmv: null,
  };
}

// Pure: asks `lookup` only for the dates of requiredRateDates, never requests, never writes 0 for a missing rate.
export function toReportedLot(lot: Lot, lookup: FxLookupFn, todayIso: string): ReportedLot {
  if (lot.currency === "EUR") return { status: "converted", lot, original: null, reason: null };
  const excluded = hardExclusion(lot);
  if (excluded !== null) return notConverted("excluded", excluded);

  const dates = requiredRateDates(lot, todayIso);
  const results = dates.map((date) => lookup(lot.currency, date));
  const blocked = blockingReason(results);
  if (blocked !== null) return blocked;

  const byDate = new Map<string, FxRate>();
  results.forEach((result, index) => {
    if (result.state !== "resolved") throw new Error(`toReportedLot: unresolved rate for ${dates[index]}`);
    byDate.set(dates[index], result.fx);
  });
  const rate = (date: string): number => {
    const fx = byDate.get(date);
    if (fx === undefined) throw new Error(`toReportedLot: no rate for ${date}`);
    return fx.rate;
  };
  return {
    status: "converted",
    lot: convertFields(lot, rate, todayIso),
    original: { currency: lot.currency, fx: [...byDate.values()] },
    reason: null,
  };
}

export interface AmountConversion {
  status: ReportedStatus;
  eur: number | null;
  fx: FxRate | null;
  reason: string | null;
}

function unavailableReason(kind: FxErrorKind): string {
  if (kind === "cache-conflict") return REASON_CONFLICT;
  if (kind === "future-date") return REASON_FUTURE_DATE;
  return REASON_UNAVAILABLE;
}

// Pure, primitive-typed: converts one displayed amount at the rate of its own date. A pending or excluded
// amount carries no figure: a missing rate is never read as 0.
export function convertAmount(value: number, currency: string, date: string, lookup: FxLookupFn): AmountConversion {
  const result = lookup(currency, date);
  if (result.state === "resolved") return { status: "converted", eur: value * result.fx.rate, fx: result.fx, reason: null };
  if (result.state === "pending") return { status: "pending", eur: null, fx: null, reason: REASON_PENDING };
  return { status: "excluded", eur: null, fx: null, reason: unavailableReason(result.reason) };
}
