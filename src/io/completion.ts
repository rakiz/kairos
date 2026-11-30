// Commit payload of the E*TRADE import (design-etrade-import §7.4 items 7-8): the assembled lots and sales, with
// the optional lot fields applied. Pure: no DOM, no store. Only committed lots and priced sales are returned.

import type { SaleEvent } from "../types/api";
import type { HypothesisEntry, HypothesisField, Lot, RealizedGains } from "../types/domain";
import { committedLots, isEsppLotId, type AssembledImport } from "./assemble";
import { distinctHypotheses } from "./hypotheses";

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
  // The distinct defaults of the whole assembled import (§3.3): counted by the summary, not the persisted copies.
  hypotheses: HypothesisEntry[];
}

// Every past-sale year lands once both values are known: qualifiedGain (derived for a complete year, entered for an
// incomplete one) and capitalGains (entered for every year). ClientContext requires finite numbers; a zero only where
// a hypothesis entry says so (capitalGains, D3). With the commit gate closed the skip never fires; it stays as a
// defensive report.
export function commitPayload(assembled: AssembledImport, optional: OptionalInputs): CommitPayload {
  const realizedGains: RealizedGains[] = [];
  const skippedYears: number[] = [];
  const committedIds = new Set(committedLots(assembled).map((lot) => lot.id));
  for (const entry of assembled.realizedGains) {
    if (entry.qualifiedGain !== null && entry.capitalGains !== null) {
      realizedGains.push({ year: entry.year, qualifiedGain: entry.qualifiedGain, capitalGains: entry.capitalGains, hypotheses: entry.hypotheses });
    } else {
      skippedYears.push(entry.year);
    }
  }
  return {
    // Both kinds persist (§5.4). A grant entry is already on every lot of its grant in the assembled lot list.
    lots: assembled.lots
      .filter((entry) => committedIds.has(entry.lot.id))
      .map((entry) => ({ ...applyOptional(entry.lot, optional[entry.lot.id]), hypotheses: entry.hypotheses })),
    sales: assembled.sales
      .filter((sale) => sale.salePricePerShare !== null)
      .map((sale) => ({ lotId: sale.lotId, saleDate: sale.saleDate, shares: sale.shares, salePricePerShare: sale.salePricePerShare ?? 0 })),
    realizedGains,
    esppExcludedFromGrossIncome: assembled.esppExcludedFromGrossIncome,
    skippedYears,
    hypotheses: distinctHypotheses(assembled.hypotheses),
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
  // One count per hypothesis field and kind (distinct (field, subject) pairs); every field and kind is present (0 when absent).
  hypothesisByField: Record<HypothesisField, Record<HypothesisKind, number>>;
  // The sellable default (availableFromDate) per lot kind: the distinct lots whose sellable date is a default (§6.1).
  availableFromByLotKind: Record<"RSU" | "ESPP", number>;
  hypothesisCount: number;
  // The fiscal ones among hypothesisCount.
  fiscalCount: number;
  // Rejected rows plus conflicts of the import (the details are folded in the read zone).
  droppedLines: number;
}

type HypothesisKind = HypothesisEntry["kind"];
const HYPOTHESIS_KINDS: HypothesisKind[] = ["hypothese", "propose"];

const HYPOTHESIS_FIELDS: HypothesisField[] = [
  "isQualified",
  "vestPricePerShare",
  "capitalGains",
  "residualSalePrice",
  "availableFromDate",
  "grantDate",
  "discountTaxedViaPayroll",
];

export function summaryOf(payload: CommitPayload, skippedLotIds: string[] = [], droppedLines = 0): ImportSummary {
  const hypotheses = distinctHypotheses(payload.hypotheses);
  const hypothesisByField = Object.fromEntries(
    HYPOTHESIS_FIELDS.map((field) => [field, Object.fromEntries(HYPOTHESIS_KINDS.map((kind) => [kind, 0]))]),
  ) as Record<HypothesisField, Record<HypothesisKind, number>>;
  for (const entry of hypotheses) hypothesisByField[entry.field][entry.kind] += 1;
  // The completion view carries no lots: the lot kind is read from the id (assemble's isEsppLotId).
  const availableFromByLotKind = { RSU: 0, ESPP: 0 };
  for (const entry of hypotheses) {
    if (entry.field === "availableFromDate") availableFromByLotKind[isEsppLotId(entry.subject) ? "ESPP" : "RSU"] += 1;
  }
  return {
    skippedLotIds,
    rsuLots: payload.lots.filter((lot) => lot.kind === "RSU").length,
    esppLots: payload.lots.filter((lot) => lot.kind === "ESPP").length,
    sales: payload.sales.length,
    realizedYears: payload.realizedGains.length,
    skippedYears: payload.skippedYears.length,
    hypothesisByField,
    availableFromByLotKind,
    hypothesisCount: hypotheses.length,
    fiscalCount: hypotheses.filter((entry) => entry.fiscal).length,
    droppedLines,
  };
}

// Realized gains of the import replace the entries of the same years; other years are kept (sorted by year).
export function mergeRealizedGains(existing: readonly RealizedGains[], incoming: readonly RealizedGains[]): RealizedGains[] {
  const incomingYears = new Set(incoming.map((entry) => entry.year));
  return [...existing.filter((entry) => !incomingYears.has(entry.year)), ...incoming].sort((left, right) => left.year - right.year);
}
