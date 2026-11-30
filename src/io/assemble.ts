// Lot assembly (design-etrade-import §7.2): mapper result + manual inputs -> domain lots, sales and
// realized-gain entries. Pure: no file, no clock, no DOM. The values the files cannot supply are applied as
// defaults (design-import-completion-ux §4) and listed as hypotheses; only the file-side gaps stay blocking.

import { cessionRegimeOf, performanceBudgetLeft } from "../engine/cession";
import { capitalGainOnSale } from "../engine/gains";
import type { SaleEvent } from "../types/api";
import type { EsppLot, HypothesisEntry, Lot, RsuLot } from "../types/domain";
import type { TaxRules } from "../types/rules";
import type { EtradeImportResult, ParsedEsppLot, ParsedRsuLot, Tracked } from "./etrade";
import {
  addDaysIso,
  availableFromDateHypothesis,
  capitalGainsHypothesis,
  distinctHypotheses,
  discountHypothesis,
  earliestVestByGrant,
  grantDateHypothesis,
  qualificationHypothesis,
  residualSalePriceHypothesis,
  vestPriceHypothesis,
} from "./hypotheses";

export interface ManualInputs {
  // Per grant number (Q1): the qualification the user answers. Without an answer the grant stays not qualified (a).
  isQualified?: Record<string, boolean>;
  // Per lot id: the vest price of a tranche, entered by the user. It wins over the mapper's value (§5.1).
  vestPriceByLot?: Record<string, number>;
  // Per lot id: the sellable date the user enters. It wins over the mapper's value (§5.1).
  sellableFromByLot?: Record<string, string>;
  // Per lot id: the budget consumed by the UNPRICED part of the lot's pre-horizon quantity (D19), added to the
  // derived part. Blocking only when that unpriced part exists; a fully priced lot needs no entry.
  budgetConsumedByLot?: Record<string, number>;
  // Per `${lotId}|${saleDate}`: the price of a sale after the horizon (§5.7).
  residualSalePrice?: Record<string, number>;
  // Per lot id: the grant date the user enters.
  grantDateByLot?: Record<string, string>;
  // Per lot id: the payroll taxation of the ESPP discount the user answers. It wins over the mapper's value (§5.1).
  discountTaxedByLot?: Record<string, boolean>;
  // Per past-sale year: the capital gains the user enters. Without an entry the year stands at 0 (c1, D3).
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
  // The defaults of this lot: its own fields, its sale keys and the qualification of its grant (§5.4).
  hypotheses: HypothesisEntry[];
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
  // The defaults of this year (§5.4).
  hypotheses: HypothesisEntry[];
}

export interface AssembledImport {
  lots: AssembledLot[];
  sales: AssembledSale[];
  realizedGains: AssembledRealizedGains[];
  esppExcludedFromGrossIncome: boolean;
  pending: PendingField[];
  // Every default applied to the import: one entry per distinct (field, subject) pair (§3.3).
  hypotheses: HypothesisEntry[];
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

// A value resolved by the precedence USER > MAPPER > DEFAULT (§5.1), with the hypothesis entry it carries, if any.
interface Resolution<T> {
  value: T;
  entry: HypothesisEntry | null;
}

function isEntry(entry: HypothesisEntry | null): entry is HypothesisEntry {
  return entry !== null;
}

// (b) and (b'): the vest price of a tranche. The unvested one takes the mapper's proposal; a vested lot with no
// price source at all takes the account price as a hypothesis. Both are fiscal (§4).
function vestPriceOf(parsed: ParsedRsuLot, id: string, manual: ManualInputs, canonical: number | null): Resolution<number> {
  const entered = manual.vestPriceByLot?.[id];
  if (entered !== undefined) return { value: entered, entry: null };
  const mapped = valueOrNull(parsed.vestPricePerShare);
  if (mapped !== null) return { value: mapped, entry: null };
  const proposed = parsed.status === "unvested" ? parsed.vestPricePerShare.proposal : null;
  if (proposed !== null) return { value: proposed, entry: vestPriceHypothesis(id, "propose") };
  if (canonical === null) return { value: 0, entry: null };
  return { value: canonical, entry: vestPriceHypothesis(id, "hypothese") };
}

// (e) The sellable date: the mapper's date when it has one; else vest + 365 days for an RSU lot, the purchase
// date for an ESPP lot (design-import-completion-ux §13).
function sellableOf(sellable: Tracked<string>, id: string, manual: ManualInputs, lotKind: "RSU" | "ESPP", fallback: string): Resolution<string> {
  const entered = manual.sellableFromByLot?.[id];
  if (entered !== undefined && entered !== "") return { value: entered, entry: null };
  const mapped = valueOrNull(sellable);
  if (mapped !== null) return { value: mapped, entry: null };
  const value = lotKind === "RSU" ? addDaysIso(fallback, 365) : fallback;
  return { value, entry: availableFromDateHypothesis(id, lotKind) };
}

// (f) The grant date: the mapper's date when it has one, else the first acquisition date of the grant.
function grantDateOf(parsed: ParsedRsuLot, id: string, manual: ManualInputs, earliest: string | undefined): Resolution<string> {
  const entered = manual.grantDateByLot?.[id];
  if (entered !== undefined && entered !== "") return { value: entered, entry: null };
  const mapped = valueOrNull(parsed.grantDate);
  if (mapped !== null) return { value: mapped, entry: null };
  if (earliest === undefined) return { value: "", entry: null };
  return { value: earliest, entry: grantDateHypothesis(id) };
}

// (a) The qualification of a grant: not qualified until the user says otherwise.
function qualificationOf(grant: string, manual: ManualInputs): Resolution<boolean> {
  const entered = manual.isQualified?.[grant];
  if (entered !== undefined) return { value: entered, entry: null };
  return { value: false, entry: qualificationHypothesis(grant) };
}

// (g) The payroll taxation of an ESPP discount: the mapper's proposal stands in when the user has not answered.
// Nothing to stand in (no value and no proposal) leaves the field blocking: no proposal is invented.
function discountOf(parsed: ParsedEsppLot, id: string, manual: ManualInputs): Resolution<boolean | null> {
  const entered = manual.discountTaxedByLot?.[id];
  if (entered !== undefined) return { value: entered, entry: null };
  const mapped = valueOrNull(parsed.discountTaxedViaPayroll);
  if (mapped !== null) return { value: mapped, entry: null };
  const proposed = parsed.discountTaxedViaPayroll.proposal;
  if (proposed !== null) return { value: proposed, entry: discountHypothesis(id) };
  return { value: null, entry: null };
}

// (c1) The capital gains of a year: 0 until the user enters another figure (D3).
function capitalGainsOf(year: number, manual: ManualInputs): Resolution<number> {
  const entered = manual.capitalGainsByYear?.[year];
  if (entered !== undefined) return { value: entered, entry: null };
  return { value: 0, entry: capitalGainsHypothesis(year) };
}

// (d) The price of a sale after the horizon: the account price stands in for a price nobody has.
function residualPriceOf(
  sale: EtradeImportResult["sales"][number],
  manual: ManualInputs,
  canonical: number | null,
): Resolution<number | null> {
  const key = `${sale.lotKey}|${sale.saleDate}`;
  const entered = manual.residualSalePrice?.[key];
  if (entered !== undefined) return { value: entered, entry: null };
  const mapped = valueOrNull(sale.salePricePerShare);
  if (mapped !== null) return { value: mapped, entry: null };
  if (canonical === null) return { value: null, entry: null };
  return { value: canonical, entry: residualSalePriceHypothesis(key) };
}

function sharedLotFields(
  parsed: { shares: number; soldBeforeHorizon: number },
  id: string,
  label: string,
  sellable: Resolution<string>,
  currentPrice: number | null,
) {
  return {
    fields: {
      id,
      label,
      holder: DEFAULT_HOLDER,
      currency: USD_CURRENCY,
      shares: parsed.shares,
      soldShares: parsed.soldBeforeHorizon,
      availableFromDate: sellable.value,
      financialPerformance: null,
      lossRiskAbsent: false,
      performanceBudgetConsumed: 0,
      currentPricePerShare: currentPrice ?? 0,
    },
    pending: pendingIf(currentPrice === null, id, "currentPricePerShare", true),
  };
}

// The fields every lot carries, whatever its kind (§7.2).
type SharedLotFields = ReturnType<typeof sharedLotFields>["fields"];

// Lot ids of the assembly (§7.2): the same identity the mapper uses for its tranches and purchases.
export const rsuLotId = (parsed: ParsedRsuLot): string => `${parsed.grantNumber}:${parsed.vestDate}`;
export const esppLotId = (parsed: ParsedEsppLot): string => `ESPP:${parsed.purchaseDate}`;
// True for an ESPP lot id: the whole id is `ESPP:<ISO date>`. An RSU id embeds its grant number, which may itself
// start with `ESPP:`, so a prefix test is not enough.
export const isEsppLotId = (id: string): boolean => /^ESPP:\d{4}-\d{2}-\d{2}$/.test(id);

// The RSU lot of a tranche: the shared fields and the ones of its kind.
function rsuLotOf(parsed: ParsedRsuLot, shared: SharedLotFields, vest: number, qualified: boolean, grantDate: string): RsuLot {
  return {
    ...shared,
    kind: "RSU",
    status: parsed.status,
    isQualified: qualified,
    grantDate,
    vestDate: parsed.vestDate,
    ageDate: null,
    purchasePricePerShare: null,
    plannedSaleYear: null,
    vestPricePerShare: vest,
  };
}

// The ESPP lot of a purchase: the shared fields and the ones of its kind.
function esppLotOf(parsed: ParsedEsppLot, shared: SharedLotFields, discount: boolean): EsppLot {
  return {
    ...shared,
    kind: "ESPP",
    purchaseDate: parsed.purchaseDate,
    purchasePricePerShare: valueOrNull(parsed.purchasePricePerShare) ?? 0,
    marketValueAtPurchasePerShare: valueOrNull(parsed.marketValueAtPurchasePerShare) ?? 0,
    offeringStartFmv: valueOrNull(parsed.offeringStartFmv),
    discountTaxedViaPayroll: discount,
  };
}

// The account price is both the current price of the lot and the price a defaulted vest price falls back to (§5.3).
function assembleRsu(
  parsed: ParsedRsuLot,
  manual: ManualInputs,
  price: number | null,
  earliest: string | undefined,
): AssembledLot {
  const id = rsuLotId(parsed);
  const vest = vestPriceOf(parsed, id, manual, price);
  const qualified = qualificationOf(parsed.grantNumber, manual);
  const grantDate = grantDateOf(parsed, id, manual, earliest);
  const sellable = sellableOf(parsed.sellableFromDate, id, manual, "RSU", parsed.vestDate);
  const shared = sharedLotFields(parsed, id, parsed.grantNumber, sellable, price);
  const lot = rsuLotOf(parsed, shared.fields, vest.value, qualified.value, grantDate.value);
  return {
    lot,
    currencyFlag: true,
    pending: shared.pending,
    hypotheses: [qualified.entry, vest.entry, sellable.entry, grantDate.entry].filter(isEntry),
  };
}

function assembleEspp(parsed: ParsedEsppLot, price: number | null, manual: ManualInputs): AssembledLot {
  const id = esppLotId(parsed);
  const discount = discountOf(parsed, id, manual);
  const sellable = sellableOf(parsed.sellableFromDate, id, manual, "ESPP", parsed.purchaseDate);
  const shared = sharedLotFields(parsed, id, parsed.purchaseDate, sellable, price);
  const lot = esppLotOf(parsed, shared.fields, discount.value ?? false);
  return {
    lot,
    currencyFlag: true,
    pending: [
      ...shared.pending,
      ...pendingIf(discount.value === null, id, "discountTaxedViaPayroll", true),
      ...pendingIf(valueOrNull(parsed.purchasePricePerShare) === null, id, "purchasePricePerShare", true),
      ...pendingIf(valueOrNull(parsed.marketValueAtPurchasePerShare) === null, id, "marketValueAtPurchasePerShare", true),
    ],
    hypotheses: [discount.entry, sellable.entry].filter(isEntry),
  };
}

// The account price applies to all lots of the issuer (§5.3): one value per snapshot. The mapper derives it once
// (accountPricePerShare); the RSU lots carry the same value and serve as a fallback.
function accountPrice(result: EtradeImportResult): number | null {
  const fromRsu = result.rsuLots.map((lot) => valueOrNull(lot.currentPricePerShare)).find((price) => price !== null);
  return valueOrNull(result.accountPricePerShare) ?? fromRsu ?? null;
}

interface SalesOf {
  sales: AssembledSale[];
  // The default of each sale, with the lot it belongs to (§5.4).
  defaults: { lotId: string; entry: HypothesisEntry }[];
}

function salesOf(result: EtradeImportResult, manual: ManualInputs, canonical: number | null): SalesOf {
  const sales: AssembledSale[] = [];
  const defaults: { lotId: string; entry: HypothesisEntry }[] = [];
  for (const sale of result.sales) {
    const price = residualPriceOf(sale, manual, canonical);
    sales.push({
      lotId: sale.lotKey,
      saleDate: sale.saleDate,
      shares: sale.shares,
      salePricePerShare: price.value,
    });
    if (price.entry !== null) defaults.push({ lotId: sale.lotKey, entry: price.entry });
  }
  return { sales, defaults };
}

// A sale default rides its lot (§5.4).
function attachSaleDefaults(lots: AssembledLot[], defaults: { lotId: string; entry: HypothesisEntry }[]): AssembledLot[] {
  return lots.map((entry) => ({
    ...entry,
    hypotheses: [
      ...entry.hypotheses,
      ...defaults.filter((item) => item.lotId === entry.lot.id).map((item) => item.entry),
    ],
  }));
}

interface RealizedOf {
  entries: AssembledRealizedGains[];
  hypotheses: HypothesisEntry[];
}

// The years of the mapper result, with their capital gains default (c1). An incomplete year keeps its gap (§4 c3).
function realizedOf(result: EtradeImportResult, manual: ManualInputs): RealizedOf {
  const entries: AssembledRealizedGains[] = [];
  const hypotheses: HypothesisEntry[] = [];
  for (const entry of result.realizedGains) {
    const capital = capitalGainsOf(entry.year, manual);
    entries.push({
      year: entry.year,
      qualifiedGain: valueOrNull(entry.qualifiedGain) ?? manual.qualifiedGainByYear?.[entry.year] ?? null,
      capitalGains: capital.value,
      complete: entry.complete,
      acknowledged: manual.acknowledgedYears?.includes(entry.year) ?? false,
      hypotheses: capital.entry === null ? [] : [capital.entry],
    });
    if (capital.entry !== null) hypotheses.push(capital.entry);
  }
  return { entries, hypotheses };
}

// An incomplete year blocks until it is acknowledged and given its qualified gain (R2-B4, arbitration 9.5). A
// complete year shows its derived qualifiedGain.
function realizedPending(entries: AssembledRealizedGains[]): PendingField[] {
  return entries.flatMap((entry) => {
    const subject = `year ${entry.year}`;
    return [
      ...pendingIf(!entry.complete && !entry.acknowledged, subject, "acknowledgement", true),
      ...pendingIf(!entry.complete && entry.qualifiedGain === null, subject, "qualifiedGain", true),
    ];
  });
}

// A sale with no price at all stays blocking: without an account price no default can be honest.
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
    hypotheses: entry.hypotheses,
  };
}

// §7.2: builds the domain values of the mapper result. The gaps the files cannot fill stay in `pending` (§4 c3, h, i, j).
export function assembleEtradeImport(result: EtradeImportResult, manual: ManualInputs, rules: TaxRules): AssembledImport {
  const price = accountPrice(result);
  const earliest = earliestVestByGrant(result.rsuLots);
  const sales = salesOf(result, manual, price);
  const lots = attachSaleDefaults(
    [
      ...result.rsuLots.map((parsed) => assembleRsu(parsed, manual, price, earliest.get(parsed.grantNumber))),
      ...result.esppLots.map((parsed) => assembleEspp(parsed, price, manual)),
    ].map((entry) => applyBudget(entry, result.preHorizonSales, manual, rules)),
    sales.defaults,
  );
  const realized = realizedOf(result, manual);
  return {
    lots,
    sales: sales.sales,
    realizedGains: realized.entries,
    esppExcludedFromGrossIncome: lots.some((entry) => entry.lot.kind === "ESPP" && entry.lot.discountTaxedViaPayroll),
    pending: [...lots.flatMap((entry) => entry.pending), ...salePending(sales.sales), ...realizedPending(realized.entries)],
    hypotheses: distinctHypotheses([
      ...lots.flatMap((entry) => entry.hypotheses),
      ...realized.hypotheses,
    ]),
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
