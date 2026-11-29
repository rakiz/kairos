// Lot assembly (design-etrade-import §7.2): mapper result + manual inputs -> domain lots, sales and
// realized-gain entries. Pure: no file, no clock, no DOM. Blocking gaps are listed, never guessed.

import { cessionRegimeOf, performanceBudgetLeft } from "../engine/cession";
import { capitalGainOnSale } from "../engine/gains";
import type { SaleEvent } from "../types/api";
import type { EsppLot, Lot, RsuLot } from "../types/domain";
import type { TaxRules } from "../types/rules";
import type { EtradeImportResult, ParsedEsppLot, ParsedRsuLot, Tracked } from "./etrade";

export interface ManualInputs {
  // Per grant number (Q1). A grant with no entry is a blocking gap.
  isQualified?: Record<string, boolean>;
  // Per lot id: the vest price of an unvested tranche, accepted or edited by the user (W5).
  vestPriceByLot?: Record<string, number>;
  // Per lot id: the sellable date when the §5.2 precedence found none.
  sellableFromByLot?: Record<string, string>;
  // Per lot id: the budget consumed by the UNPRICED part of the lot's pre-horizon quantity (D19), added to the
  // derived part. Blocking only when that unpriced part exists; a fully priced lot needs no entry.
  budgetConsumedByLot?: Record<string, number>;
  // Per `${lotId}|${saleDate}`: the price of a post-horizon residual sale (§5.7).
  residualSalePrice?: Record<string, number>;
  // Per lot id: the grant date when the mapper found none (a blocking gap; ISO date entered by the user).
  grantDateByLot?: Record<string, string>;
  // Per lot id: the accepted or edited discountTaxedViaPayroll (the mapper only proposes it, W5).
  discountTaxedByLot?: Record<string, boolean>;
  // Every past-sale year (§7.4.7c): capitalGains is manual-required on every year (blocking, §7.4 step 4).
  capitalGainsByYear?: Record<number, number>;
  // Incomplete years only (R2-B4, arbitration 9.5): the qualifiedGain the importer cannot compute, entered by the user.
  qualifiedGainByYear?: Record<number, number>;
  // Incomplete years only: the user acknowledges the gap.
  acknowledgedYears?: number[];
}

export interface PendingField {
  subject: string;
  field: string;
  blocking: boolean;
}

export interface AssembledLot {
  lot: Lot;
  // Q5/R2-B6: every imported lot is USD; the flag stays visible and the lot is not simulable.
  currencyFlag: true;
  // Draft values stand in for blocking gaps; a lot with a blocking entry is never committed.
  pending: PendingField[];
}

export interface AssembledSale {
  lotId: string;
  saleDate: string;
  shares: number;
  salePricePerShare: number | null;
}

export interface AssembledRealizedGains {
  year: number;
  qualifiedGain: number | null;
  capitalGains: number | null;
  complete: boolean;
  acknowledged: boolean;
}

export interface AssembledImport {
  lots: AssembledLot[];
  sales: AssembledSale[];
  realizedGains: AssembledRealizedGains[];
  esppExcludedFromGrossIncome: boolean;
  pending: PendingField[];
}

const USD_CURRENCY = "USD";
const UNPRICED_EPSILON = 1e-6;
const DEFAULT_HOLDER = "client";

function pendingIf(condition: boolean, subject: string, field: string, blocking: boolean): PendingField[] {
  return condition ? [{ subject, field, blocking }] : [];
}

function valueOrNull<T>(tracked: Tracked<T>): T | null {
  return tracked.value;
}

function rsuPrices(parsed: ParsedRsuLot, id: string, manual: ManualInputs): { vest: number; pending: PendingField[] } {
  const accepted = manual.vestPriceByLot?.[id];
  const vest = valueOrNull(parsed.vestPricePerShare) ?? accepted ?? null;
  const unvested = parsed.status === "unvested";
  const pending = pendingIf(vest === null || (unvested && accepted === undefined), id, "vestPricePerShare", true);
  return { vest: vest ?? 0, pending };
}

function sharedLotFields(parsed: { shares: number; soldBeforeHorizon: number }, id: string, label: string, sellable: Tracked<string>, manual: ManualInputs, currentPrice: number | null) {
  const availableFromDate = valueOrNull(sellable) ?? manual.sellableFromByLot?.[id] ?? null;
  const pending = [
    ...pendingIf(availableFromDate === null, id, "availableFromDate", true),
    ...pendingIf(currentPrice === null, id, "currentPricePerShare", true),
  ];
  return {
    fields: {
      id,
      label,
      holder: DEFAULT_HOLDER,
      currency: USD_CURRENCY,
      shares: parsed.shares,
      soldShares: parsed.soldBeforeHorizon,
      availableFromDate: availableFromDate ?? "",
      financialPerformance: null,
      lossRiskAbsent: false,
      performanceBudgetConsumed: 0,
      currentPricePerShare: currentPrice ?? 0,
    },
    pending,
  };
}

// Lot ids of the assembly (§7.2): the same identity the mapper uses for its tranches and purchases.
export const rsuLotId = (parsed: ParsedRsuLot): string => `${parsed.grantNumber}:${parsed.vestDate}`;
export const esppLotId = (parsed: ParsedEsppLot): string => `ESPP:${parsed.purchaseDate}`;

function assembleRsu(parsed: ParsedRsuLot, manual: ManualInputs, currentPrice: number | null): AssembledLot {
  const id = rsuLotId(parsed);
  const prices = rsuPrices(parsed, id, manual);
  const qualified = manual.isQualified?.[parsed.grantNumber];
  const grantDate = valueOrNull(parsed.grantDate) ?? manual.grantDateByLot?.[id] ?? null;
  const shared = sharedLotFields(parsed, id, parsed.grantNumber, parsed.sellableFromDate, manual, currentPrice);
  const lot: RsuLot = {
    ...shared.fields,
    kind: "RSU",
    status: parsed.status,
    isQualified: qualified ?? false,
    grantDate: grantDate ?? "",
    vestDate: parsed.vestDate,
    ageDate: null,
    purchasePricePerShare: null,
    plannedSaleYear: null,
    vestPricePerShare: prices.vest,
  };
  const pending = [
    ...shared.pending,
    ...prices.pending,
    ...pendingIf(qualified === undefined, id, "isQualified", true),
    ...pendingIf(grantDate === null, id, "grantDate", true),
  ];
  return { lot, currencyFlag: true, pending };
}

function assembleEspp(parsed: ParsedEsppLot, currentPrice: number | null, manual: ManualInputs): AssembledLot {
  const id = esppLotId(parsed);
  const shared = sharedLotFields(parsed, id, parsed.purchaseDate, parsed.sellableFromDate, manual, currentPrice);
  // W5: a proposal is not a value. Unless the user accepted or edited it, the field stays blocking.
  const accepted = manual.discountTaxedByLot?.[id];
  const discount = valueOrNull(parsed.discountTaxedViaPayroll) ?? accepted ?? null;
  const lot: EsppLot = {
    ...shared.fields,
    kind: "ESPP",
    purchaseDate: parsed.purchaseDate,
    purchasePricePerShare: valueOrNull(parsed.purchasePricePerShare) ?? 0,
    marketValueAtPurchasePerShare: valueOrNull(parsed.marketValueAtPurchasePerShare) ?? 0,
    offeringStartFmv: valueOrNull(parsed.offeringStartFmv),
    discountTaxedViaPayroll: discount ?? false,
  };
  const pending = [
    ...shared.pending,
    ...pendingIf(discount === null, id, "discountTaxedViaPayroll", true),
    ...pendingIf(valueOrNull(parsed.purchasePricePerShare) === null, id, "purchasePricePerShare", true),
    ...pendingIf(valueOrNull(parsed.marketValueAtPurchasePerShare) === null, id, "marketValueAtPurchasePerShare", true),
  ];
  return { lot, currencyFlag: true, pending };
}

// The account price applies to all lots of the issuer (§5.3): one value per snapshot. The mapper derives it once
// (accountPricePerShare); the RSU lots carry the same value and serve as a fallback.
function accountPrice(result: EtradeImportResult): number | null {
  const fromRsu = result.rsuLots.map((lot) => valueOrNull(lot.currentPricePerShare)).find((price) => price !== null);
  return valueOrNull(result.accountPricePerShare) ?? fromRsu ?? null;
}

function salesOf(result: EtradeImportResult, manual: ManualInputs): AssembledSale[] {
  return result.sales.map((sale) => {
    const key = `${sale.lotKey}|${sale.saleDate}`;
    return {
      lotId: sale.lotKey,
      saleDate: sale.saleDate,
      shares: sale.shares,
      salePricePerShare: valueOrNull(sale.salePricePerShare) ?? manual.residualSalePrice?.[key] ?? null,
    };
  });
}

function realizedOf(result: EtradeImportResult, manual: ManualInputs): AssembledRealizedGains[] {
  return result.realizedGains.map((entry) => ({
    year: entry.year,
    qualifiedGain: valueOrNull(entry.qualifiedGain) ?? manual.qualifiedGainByYear?.[entry.year] ?? null,
    capitalGains: manual.capitalGainsByYear?.[entry.year] ?? valueOrNull(entry.capitalGains),
    complete: entry.complete,
    acknowledged: manual.acknowledgedYears?.includes(entry.year) ?? false,
  }));
}

// capitalGains is blocking on EVERY past-sale year (the mapper marks it manual-required, §7.4 step 4). A complete year
// shows its derived qualifiedGain; an incomplete year needs the manual qualifiedGain and the acknowledgement (9.5).
function realizedPending(entries: AssembledRealizedGains[]): PendingField[] {
  return entries.flatMap((entry) => {
    const subject = `year ${entry.year}`;
    return [
      ...pendingIf(!entry.complete && !entry.acknowledged, subject, "acknowledgement", true),
      ...pendingIf(!entry.complete && entry.qualifiedGain === null, subject, "qualifiedGain", true),
      ...pendingIf(entry.capitalGains === null, subject, "capitalGains", true),
    ];
  });
}

function salePending(sales: AssembledSale[]): PendingField[] {
  return sales.flatMap((sale) =>
    pendingIf(sale.salePricePerShare === null, sale.lotId, `residual sale price ${sale.saleDate}`, true),
  );
}

// D19 (§5.8): the derived budget of one lot. The priced pre-horizon sales are derived; a lot whose pre-horizon
// quantity includes an unpriced residual needs the manual addend for that part (blocking until entered).
function applyBudget(entry: AssembledLot, priced: EtradeImportResult["preHorizonSales"], manual: ManualInputs, rules: TaxRules): AssembledLot {
  const lot = entry.lot;
  const lines = priced.filter((sale) => sale.lotKey === lot.id && sale.salePricePerShare.value !== null);
  const pricedShares = lines.reduce((total, sale) => total + sale.shares, 0);
  const unpriced = lot.soldShares - pricedShares > UNPRICED_EPSILON;
  const sales: SaleEvent[] = lines.map((sale) => ({
    lotId: lot.id,
    saleDate: sale.saleDate,
    shares: sale.shares,
    salePricePerShare: sale.salePricePerShare.value ?? 0,
  }));
  const derived = performanceBudgetConsumedOf(lot, sales, rules);
  const addend = unpriced ? manual.budgetConsumedByLot?.[lot.id] : undefined;
  return {
    lot: { ...lot, performanceBudgetConsumed: derived + (addend ?? 0) },
    currencyFlag: true,
    pending: [...entry.pending, ...pendingIf(unpriced && addend === undefined, lot.id, "performanceBudgetConsumed", true)],
  };
}

// §7.2: builds the domain values of the mapper result. Blocking gaps (§7.4 item 7) are listed in `pending`.
export function assembleEtradeImport(result: EtradeImportResult, manual: ManualInputs, rules: TaxRules): AssembledImport {
  const price = accountPrice(result);
  const lots: AssembledLot[] = [
    ...result.rsuLots.map((parsed) => assembleRsu(parsed, manual, price)),
    ...result.esppLots.map((parsed) => assembleEspp(parsed, price, manual)),
  ].map((entry) => applyBudget(entry, result.preHorizonSales, manual, rules));
  const sales = salesOf(result, manual);
  const realizedGains = realizedOf(result, manual);
  return {
    lots,
    sales,
    realizedGains,
    esppExcludedFromGrossIncome: lots.some((entry) => entry.lot.kind === "ESPP" && entry.lot.discountTaxedViaPayroll),
    pending: [...lots.flatMap((entry) => entry.pending), ...salePending(sales), ...realizedPending(realizedGains)],
  };
}

// True when the assembled import carries no blocking gap (§7.4 item 8, the blocking part).
export function canCommit(assembled: AssembledImport): boolean {
  return assembled.pending.every((entry) => !entry.blocking);
}

// Only the assembled lots with no blocking gap are safe to hand over to the app.
export function committedLots(assembled: AssembledImport): Lot[] {
  return assembled.lots.filter((entry) => entry.pending.every((gap) => !gap.blocking)).map((entry) => entry.lot);
}

// D19 (§5.8, W6): performance budget consumed by the priced pre-horizon sales of one lot, computed with
// the engine's own split (cession.ts). The sequence is the lot's own pre-horizon sales in date order: each
// sale sees the shares sold before it (soldShares starts at 0) and the budget consumed so far. The lot's
// stored soldShares and performanceBudgetConsumed are not read.
export function performanceBudgetConsumedOf(lot: Lot, pricedSales: SaleEvent[], rules: TaxRules): number {
  const ordered = [...pricedSales].sort((left, right) => (left.saleDate < right.saleDate ? -1 : left.saleDate > right.saleDate ? 1 : 0));
  let consumed = 0;
  let soldBefore = 0;
  for (const sale of ordered) {
    const working = { ...lot, soldShares: soldBefore, performanceBudgetConsumed: 0 };
    const gain = capitalGainOnSale(working, sale.shares, sale.salePricePerShare, rules);
    const budgetLeft = performanceBudgetLeft(working, consumed, rules);
    consumed += cessionRegimeOf(working, sale, gain, budgetLeft, rules).budgetUsed;
    soldBefore += sale.shares;
  }
  return consumed;
}

// B6 (Q5): non-EUR lots are never simulable until the FX step. Returns the labels of the refused lots.
export function nonSimulableLots(lots: readonly Lot[]): string[] {
  return lots.filter((lot) => lot.currency !== "EUR").map((lot) => lot.label);
}
