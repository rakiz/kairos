import type { QualifiedSplit } from "../types/api";
import type { ClientContext, EsppLot, RsuLot } from "../types/domain";
import type { TaxRules } from "../types/rules";

// Remaining qualified-gain room for the year. Realized gains count only in their own year (H15, Q3).
export function capRemainingFor(year: number, ctx: ClientContext, rules: TaxRules): number {
  const prior = ctx.realizedGains
    .filter((entry) => entry.year === year)
    .reduce((sum, entry) => sum + entry.qualifiedGain, 0);
  return Math.max(0, rules.legalThreshold - prior);
}

// Per-share basis of an RSU sale. Under realizedCap the qualified basis is capped at the sale price,
// so the lot never shows a capital loss (design §3.1). Non-qualified RSU always uses the vest price.
function rsuBasisPerShare(lot: RsuLot, salePrice: number, rules: TaxRules): number {
  const capped = rules.qualifiedPlan.lossTreatment === "realizedCap" && lot.isQualified;
  return capped ? Math.min(lot.vestPricePerShare, salePrice) : lot.vestPricePerShare;
}

// Acquisition gain of a qualified sale, before the cap split (design §3.1).
export function qualifiedBase(lot: RsuLot, shares: number, salePrice: number, rules: TaxRules): number {
  return rsuBasisPerShare(lot, salePrice, rules) * shares;
}

// Splits a base into the part under the cap (allowance applies to IR) and the part over it (salary).
export function splitAgainstCap(base: number, capRemaining: number, allowanceRate: number): QualifiedSplit {
  const withinCapGross = Math.min(base, Math.max(0, capRemaining));
  return {
    withinCapGross,
    overCapGross: base - withinCapGross,
    withinCapTaxable: withinCapGross * (1 - allowanceRate),
  };
}

// Vest-time salary benefit of a non-qualified RSU lot at the vest price. `shares` is the
// remaining count (D16): shares sold before the horizon were already taxed at their vest.
export function nonQualifiedVestGain(lot: RsuLot, shares: number): number {
  return shares * lot.vestPricePerShare;
}

// ESPP discount: market value at purchase minus purchase price, on the shares bought.
export function esppDiscount(lot: EsppLot, shares: number): number {
  return (lot.marketValueAtPurchasePerShare - lot.purchasePricePerShare) * shares;
}

// Capital gain of one sale. ESPP basis is the market value at purchase; RSU basis is the vest price
// (capped under realizedCap for qualified lots).
export function capitalGainOnSale(
  lot: RsuLot | EsppLot,
  shares: number,
  salePrice: number,
  rules: TaxRules,
): number {
  if (lot.kind === "ESPP") return (salePrice - lot.marketValueAtPurchasePerShare) * shares;
  return (salePrice - rsuBasisPerShare(lot, salePrice, rules)) * shares;
}

// Same-year netting of capital gains and losses. A net loss is reported as unusedLoss and never
// carried forward (H8).
export function netSameYear(gains: readonly number[]): { net: number; unusedLoss: number } {
  const total = gains.reduce((sum, gain) => sum + gain, 0);
  return total >= 0 ? { net: total, unusedLoss: 0 } : { net: 0, unusedLoss: -total };
}
