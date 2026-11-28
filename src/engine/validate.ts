import type { SimulationInput } from "../types/api";
import type { TaxRules } from "../types/rules";
import type { Lot } from "../types/domain";
import { isIsoDate } from "../util/guards";

function fail(message: string): never {
  throw new Error(`Invalid simulation input: ${message}`);
}

function isNonNegativeFinite(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

// Every price of the lot (nullable inert fields are checked only when set).
function lotPrices(lot: Lot): number[] {
  if (lot.kind === "RSU") {
    const inert = lot.purchasePricePerShare === null ? [] : [lot.purchasePricePerShare];
    return [lot.vestPricePerShare, lot.currentPricePerShare, ...inert];
  }
  return [lot.purchasePricePerShare, lot.marketValueAtPurchasePerShare, lot.currentPricePerShare];
}

// Every date of the lot: availability, grant and vest for RSU, purchase for ESPP.
function lotDates(lot: Lot): string[] {
  if (lot.kind === "RSU") return [lot.availableFromDate, lot.grantDate, lot.vestDate];
  return [lot.availableFromDate, lot.purchaseDate];
}

function validateLot(lot: Lot): void {
  const who = `lot "${lot.id}"`;
  if (!Number.isInteger(lot.shares) || lot.shares <= 0) fail(`${who} shares must be an integer > 0`);
  if (!Number.isInteger(lot.soldShares) || lot.soldShares < 0 || lot.soldShares > lot.shares) {
    fail(`${who} soldShares must be an integer between 0 and shares`);
  }
  if (!lotDates(lot).every(isIsoDate)) fail(`${who} dates must be ISO yyyy-mm-dd`);
  // domain.ts defines availableFromDate as the vest (RSU) or purchase (ESPP) date; a mismatch would shift the vest-year income.
  if (lot.kind === "RSU" && lot.availableFromDate !== lot.vestDate) {
    fail(`${who} availableFromDate must equal vestDate`);
  }
  if (lot.kind === "ESPP" && lot.availableFromDate !== lot.purchaseDate) {
    fail(`${who} availableFromDate must equal purchaseDate`);
  }
  if (!lotPrices(lot).every(isNonNegativeFinite)) fail(`${who} prices must be finite and >= 0`);
}

function validateLots(input: SimulationInput): Map<string, Lot> {
  const lots = new Map<string, Lot>();
  for (const lot of input.lots) {
    if (lots.has(lot.id)) fail(`duplicate lot id "${lot.id}"`);
    validateLot(lot);
    lots.set(lot.id, lot);
  }
  return lots;
}

function validateContext(input: SimulationInput, rules: TaxRules): void {
  const ctx = input.context;
  const minimum = rules.incomeTax.baseParts[ctx.filingStatus];
  if (ctx.householdParts < minimum) fail(`householdParts must be >= ${minimum} for ${ctx.filingStatus}`);
  const steps = ctx.householdParts / rules.incomeTax.partStep;
  if (Math.abs(steps - Math.round(steps)) > 1e-9) {
    fail(`householdParts must be a multiple of ${rules.incomeTax.partStep}`);
  }
  if (!isNonNegativeFinite(ctx.annualGrossIncome)) fail("annualGrossIncome must be finite and >= 0");
  const payrollEspp = input.lots.some((lot) => lot.kind === "ESPP" && lot.discountTaxedViaPayroll);
  if (payrollEspp && !ctx.esppExcludedFromGrossIncome) {
    fail("esppExcludedFromGrossIncome must be true when an ESPP discount is taxed via payroll");
  }
}

function validateSales(input: SimulationInput, lots: Map<string, Lot>): void {
  const ordered = [...input.sales].sort((a, b) => (a.saleDate < b.saleDate ? -1 : a.saleDate > b.saleDate ? 1 : 0));
  const sold = new Map<string, number>();
  for (const sale of ordered) {
    const lot = lots.get(sale.lotId);
    if (lot === undefined) fail(`sale references unknown lot "${sale.lotId}"`);
    const who = `sale of lot "${sale.lotId}" on ${sale.saleDate}`;
    if (!isIsoDate(sale.saleDate)) fail(`${who}: saleDate must be an ISO date`);
    if (!Number.isInteger(sale.shares) || sale.shares <= 0) fail(`${who}: shares must be an integer > 0`);
    if (!isNonNegativeFinite(sale.salePricePerShare)) fail(`${who}: price must be finite and >= 0`);
    if (sale.saleDate < lot.availableFromDate) fail(`${who}: saleDate precedes availableFromDate`);
    const total = (sold.get(lot.id) ?? 0) + sale.shares;
    if (total > lot.shares - lot.soldShares) {
      fail(`${who}: cumulative sales exceed the shares still held`);
    }
    sold.set(lot.id, total);
  }
}

// Design §5.2. Throws on the first violation; the message names the lot or sale.
export function validateSimulationInput(input: SimulationInput, rules: TaxRules): void {
  const lots = validateLots(input);
  validateContext(input, rules);
  validateSales(input, lots);
}
