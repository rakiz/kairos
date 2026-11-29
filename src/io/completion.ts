// Commit payload of the E*TRADE import (design-etrade-import §7.4 items 7-8): the assembled lots and sales, with
// the optional lot fields applied. Pure: no DOM, no store. Only committed lots and priced sales are returned.

import type { SaleEvent } from "../types/api";
import type { Lot, RealizedGains } from "../types/domain";
import { committedLots, type AssembledImport } from "./assemble";

// Optional lot fields (§7.4.7): holder, ageDate, plannedSaleYear (RSU only), D19 declared-absent fields.
export interface OptionalLotFields {
  holder?: string;
  ageDate?: string;
  plannedSaleYear?: number;
  financialPerformance?: number;
  lossRiskAbsent?: boolean;
}

export type OptionalInputs = Record<string, OptionalLotFields | undefined>;

export function applyOptional(lot: Lot, optional: OptionalLotFields | undefined): Lot {
  const holder = optional?.holder !== undefined && optional.holder.trim() !== "" ? optional.holder.trim() : lot.holder;
  const financialPerformance = optional?.financialPerformance ?? lot.financialPerformance;
  const lossRiskAbsent = optional?.lossRiskAbsent ?? lot.lossRiskAbsent;
  if (lot.kind === "RSU") {
    return {
      ...lot,
      holder,
      financialPerformance,
      lossRiskAbsent,
      ageDate: optional?.ageDate ?? lot.ageDate,
      plannedSaleYear: optional?.plannedSaleYear ?? lot.plannedSaleYear,
    };
  }
  return { ...lot, holder, financialPerformance, lossRiskAbsent };
}

export interface CommitPayload {
  lots: Lot[];
  sales: SaleEvent[];
  realizedGains: RealizedGains[];
  esppExcludedFromGrossIncome: boolean;
  // Years not landed (defensive: the commit gate keeps both values required for every past-sale year).
  skippedYears: number[];
}

// Every past-sale year lands once both values are known: qualifiedGain (derived for a complete year, entered for an
// incomplete one) and capitalGains (entered for every year). ClientContext requires finite numbers, never a zero.
// With the commit gate closed the skip never fires; it stays as a defensive report.
export function commitPayload(assembled: AssembledImport, optional: OptionalInputs): CommitPayload {
  const realizedGains: RealizedGains[] = [];
  const skippedYears: number[] = [];
  for (const entry of assembled.realizedGains) {
    if (entry.qualifiedGain !== null && entry.capitalGains !== null) {
      realizedGains.push({ year: entry.year, qualifiedGain: entry.qualifiedGain, capitalGains: entry.capitalGains });
    } else {
      skippedYears.push(entry.year);
    }
  }
  return {
    lots: committedLots(assembled).map((lot) => applyOptional(lot, optional[lot.id])),
    sales: assembled.sales
      .filter((sale) => sale.salePricePerShare !== null)
      .map((sale) => ({ lotId: sale.lotId, saleDate: sale.saleDate, shares: sale.shares, salePricePerShare: sale.salePricePerShare ?? 0 })),
    realizedGains,
    esppExcludedFromGrossIncome: assembled.esppExcludedFromGrossIncome,
    skippedYears,
  };
}

// What a committed import added, as counts only: no client value leaves the completion view.
export interface ImportSummary {
  rsuLots: number;
  esppLots: number;
  sales: number;
  realizedYears: number;
  skippedYears: number;
  // Incoming lots whose id already existed in the dossier: skipped, never appended twice (ids only).
  skippedLotIds: string[];
}

export function summaryOf(payload: CommitPayload, skippedLotIds: string[] = []): ImportSummary {
  return {
    skippedLotIds,
    rsuLots: payload.lots.filter((lot) => lot.kind === "RSU").length,
    esppLots: payload.lots.filter((lot) => lot.kind === "ESPP").length,
    sales: payload.sales.length,
    realizedYears: payload.realizedGains.length,
    skippedYears: payload.skippedYears.length,
  };
}

// Realized gains of the import replace the entries of the same years; other years are kept (sorted by year).
export function mergeRealizedGains(existing: readonly RealizedGains[], incoming: readonly RealizedGains[]): RealizedGains[] {
  const incomingYears = new Set(incoming.map((entry) => entry.year));
  return [...existing.filter((entry) => !incomingYears.has(entry.year)), ...incoming].sort((left, right) => left.year - right.year);
}
