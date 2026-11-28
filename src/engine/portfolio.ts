import type { SimulationInput } from "../types/api";
import type { ClientContext, Lot } from "../types/domain";
import type { TaxRules } from "../types/rules";
import { validateSimulationInput } from "./validate";

// Sensitisation threshold read from the rules file (`pedagogy`), never typed in code (D15b).
export function isConcentrationAlert(ratio: number | null, rules: TaxRules): boolean {
  return ratio !== null && ratio > rules.pedagogy.concentrationAlertRatio;
}

// Only the lots reported in euros enter the totals; a USD lot waits for the FX conversion (D11, wave 4).
export function eurLots(lots: readonly Lot[]): Lot[] {
  return lots.filter((lot) => lot.currency === "EUR");
}

// ESPP shares are acquired at purchase; RSU shares count as acquired once vested.
export function isAcquired(lot: Lot): boolean {
  return lot.kind === "ESPP" || lot.status === "vested";
}

export function heldShares(lot: Lot): number {
  return lot.shares - lot.soldShares;
}

// Reference price: the current price (cours de référence). Hypothesis shown on the figure caption.
export function lotMarketValue(lot: Lot): number {
  return heldShares(lot) * lot.currentPricePerShare;
}

// Acquisition basis per share: RSU vest price (valeur au vesting), ESPP market value at purchase
// (the discount is already the acquisition gain, so it is not counted as latent gain).
export function lotAcquisitionBasis(lot: Lot): number {
  return lot.kind === "RSU" ? lot.vestPricePerShare : lot.marketValueAtPurchasePerShare;
}

export function lotLatentGain(lot: Lot): number {
  return heldShares(lot) * (lot.currentPricePerShare - lotAcquisitionBasis(lot));
}

export function marketValue(lots: readonly Lot[]): number {
  return lots.reduce((sum, lot) => sum + lotMarketValue(lot), 0);
}

export function latentGain(lots: readonly Lot[]): number {
  return lots.reduce((sum, lot) => sum + lotLatentGain(lot), 0);
}

// Share of the investable wealth held in employer stock: stock / (stock + otherInvestableAssets).
// `vested` counts acquired lots only; `all` adds unvested RSU. Null when the denominator is zero.
export interface Concentration {
  vested: number | null;
  all: number | null;
}

function ratio(stock: number, other: number): number | null {
  const total = stock + other;
  return total > 0 ? stock / total : null;
}

export function concentrationRatio(lots: readonly Lot[], otherInvestableAssets: number): Concentration {
  const vested = lots.filter(isAcquired);
  return {
    vested: ratio(marketValue(vested), otherInvestableAssets),
    all: ratio(marketValue(lots), otherInvestableAssets),
  };
}

// Engine validation of the whole portfolio: null when valid, else the engine's message (English).
// Translation to French is the UI's job (util/engineMessages.ts), so the engine stays language-free.
// No sales exist in the UI yet, so the sale-side checks of validateSimulationInput are inert here.
export function validationError(
  lots: readonly Lot[],
  context: ClientContext,
  rules: TaxRules,
): string | null {
  // No sale exists, so the horizon only needs to be a valid integer: the ruleset year stands in.
  const input: SimulationInput = { lots, sales: [], context, horizonStartYear: rules.taxYear };
  try {
    validateSimulationInput(input, rules);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
